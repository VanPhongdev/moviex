import { randomUUID } from 'node:crypto'
import { visible, type Tx } from '../catalog/store.js'

type Event = { key: string, body: string }

async function deliver(tx: Tx, movieId: string, events: Event[], target?: string) {
  if (!events.length) return
  const existing = await tx.notification.findMany({
    where: { idempotencyKey: { in: events.map(event => event.key) } }, select: { idempotencyKey: true },
  })
  const sent = new Set(existing.map(row => row.idempotencyKey))
  const fresh = events.filter(event => !sent.has(event.key))
  if (!fresh.length) return
  const recipients = (after?: string) => tx.user.findMany({ where: {
    ...(after ? { id: { gt: after } } : {}),
    state: 'ACTIVE', verifiedAt: { not: null }, lockedAt: null, deletedAt: null,
    ...(target ? { id: target } : { bookmarks: { some: { movieId } } }),
    OR: [{ preferences: null }, { preferences: target ? { replies: true } : { releases: true } }],
  }, select: { id: true }, orderBy: { id: 'asc' }, take: 500 })
  let page = await recipients()
  if (!page.length) return
  const now = new Date()
  const notices = fresh.map(event => ({
    id: randomUUID(), movieId, idempotencyKey: event.key, body: event.body, sentAt: now, state: 'SENT' as const,
    ...(target ? { type: 'REPLY', audience: 'SELECTED', title: 'Phản hồi mới' } as const
      : { type: 'RELEASE', audience: 'BOOKMARKS', title: 'Phim yêu thích' } as const),
  }))
  await tx.notification.createMany({ data: notices })
  while (page.length) {
    const batch = Math.floor(500 / page.length)
    for (let i = 0; i < notices.length; i += batch) {
      const data = notices.slice(i, i + batch).flatMap(notice => page.map(({ id }) => ({
        userId: id, notificationId: notice.id, deliveredAt: now, state: 'DELIVERED' as const,
      })))
      await tx.userNotification.createMany({ data })
    }
    if (page.length < 500 || target) break
    page = await recipients(page[page.length - 1].id)
  }
}

export async function release(tx: Tx, movieId: string, scope: { seasonId?: string, episodeId?: string } = {}) {
  const movie = await tx.movie.findFirst({ where: { id: movieId, ...visible, bookmarks: { some: {} } }, select: { title: true } })
  if (!movie) return
  const events: Event[] = []
  if (!scope.episodeId && !scope.seasonId) {
    events.push({ key: 'movie:' + movieId, body: movie.title + ' đã được công khai.' })
  }
  const episodes = await tx.episode.findMany({ where: {
    ...visible, id: scope.episodeId, season: { movieId, ...visible, id: scope.seasonId },
  }, select: { id: true, kind: true } })
  for (const e of episodes) {
    const label = e.kind === 'MOVIE' ? ' đã có bản phát.' : ' có tập mới.'
    events.push({ key: 'episode:' + e.id, body: movie.title + label })
  }
  await deliver(tx, movieId, events)
}

export function reply(tx: Tx, movieId: string, replyId: string, recipient: string) {
  return deliver(tx, movieId, [{ key: 'reply:' + replyId, body: 'Có người đã trả lời bình luận của bạn.' }], recipient)
}
