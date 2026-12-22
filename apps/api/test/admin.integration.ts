import { AdminStore } from '../src/modules/admin/store.js'
import { ConflictException } from '@nestjs/common'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import bcrypt from 'bcrypt'
import { config } from 'dotenv'
import { createClient } from '../src/database/client.js'
import { Delivery } from '../src/modules/admin/notifications.js'
import { Prisma, type SystemSetting } from '../src/generated/prisma/client.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const base = '/api/v1'
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const root = randomUUID(), second = randomUUID(), member = randomUUID(), other = randomUUID()
const movieId = randomUUID(), genre = randomUUID(), episodeId = randomUUID()
const ids = [root, second, member, other]
const password = randomUUID()
const createdAt = new Date('2032-02-01T00:00:00Z')
let admin: string, user: string, peer: string
let api: ReturnType<typeof request>
let app: INestApplication
let backup: SystemSetting[] | undefined
const get = (path: string, auth = admin) => api.get(base + path).set('Authorization', auth)
const post = (path: string, body = {}, auth = admin) => api.post(base + path).set('Authorization', auth).send(body)
const patch = (path: string, body: object, auth = admin) => api.patch(base + path).set('Authorization', auth).send(body)
const login = async (id: string) => 'Bearer ' + (await api.post(base + '/auth/login').set('Origin', origin)
  .send({ email: id + '@example.invalid', password }).expect(200)).body.accessToken
const users = '/admin/users/'
const settings = '/admin/settings'
const notices = '/admin/notifications'
const keys = ['MAINTENANCE', 'VIDEO', 'COMMENTS_ENABLED'] as const

before(async () => {
  const [result] = await db.$queryRaw<{name: string}[]>`SELECT DATABASE() AS name`
  assert.equal(result.name, 'moviex_test')
  assert.equal(await db.notification.count({ where: { state: 'SCHEDULED' } }), 0)
  backup = await db.systemSetting.findMany({ where: { key: { in: [...keys] } } })
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  api = request(app.getHttpServer())
  const passwordHash = await bcrypt.hash(password, 10)
  for (const id of ids) await db.user.create({ data: {
    id, email: id + '@example.invalid', passwordHash, displayName: 'Fixture', verifiedAt: new Date(),
    role: id === root || id === second ? 'ADMIN' : 'USER', createdAt: id === member ? createdAt : undefined,
  } })
  admin = await login(root)
  peer = await login(second)
  user = await login(member)
  await db.genre.create({ data: { id: genre, name: genre, slug: genre } })
  await db.movie.create({ data: {
    id: movieId, title: movieId, slug: movieId, kind: 'MOVIE', ageRating: 'P', language: 'vi', releaseYear: 2024,
    publishState: 'PUBLISHED', publishedAt: new Date(), synopsis: 'Fixture', genres: { create: { genreId: genre } },
    seasons: { create: { number: 0, title: 'Fixture', episodes: { create: { number: 0, title: 'Fixture', id: episodeId } } } },
  } })
})

after(async () => {
  await app?.close()
  if (backup) {
    const userId = { in: ids }
    const broadcasts = await db.notification.findMany({ where: { authorId: root }, select: { id: true } })
    const targets = { in: broadcasts.map(x => x.id) }
    const restore = backup
    await db.$transaction(async tx => {
      await tx.systemSetting.deleteMany({ where: { key: { in: [...keys] } } })
      for (const row of restore) await tx.systemSetting.create({ data: { ...row, value: row.value ?? Prisma.JsonNull } })
      await tx.userNotification.deleteMany({ where: { notificationId: targets } })
      await tx.notification.deleteMany({ where: { id: targets } })
      await tx.notificationPreference.deleteMany({ where: { userId } })
      await tx.commentReport.deleteMany({ where: { reporterId: userId } })
      await tx.movieReport.deleteMany({ where: { reporterId: userId } })
      await tx.comment.deleteMany({ where: { movieId } })
      await tx.rating.deleteMany({ where: { movieId } })
      await tx.movieViewEvent.deleteMany({ where: { episodeId } })
      await tx.episode.deleteMany({ where: { id: episodeId } })
      await tx.season.deleteMany({ where: { movieId } })
      await tx.movieGenre.deleteMany({ where: { movieId } })
      await tx.movie.deleteMany({ where: { id: movieId } })
      await tx.genre.deleteMany({ where: { id: genre } })
      await tx.auditLog.deleteMany({ where: { OR: [{ actorId: userId }, { targetId: targets }] } })
      await tx.refreshSession.deleteMany({ where: { userId } })
      await tx.user.deleteMany({ where: { id: userId } })
    })
  }
  await db.$disconnect()
})

test('Swagger and direct access on all admin resource collections', async () => {
  const paths = (await api.get('/api/docs-json').expect(200)).body.paths
  for (const name of ['movies','genres','countries','people','seasons','episodes','banners','media','jobs',
    'media/metrics','users','comments','ratings','reports','notifications','settings','dashboard','audit-logs']) {
    const path = '/admin/' + name
    assert.ok(paths[base + path]?.get.security, name)
    await api.get(base + path).expect(401)
    await get(path, user).expect(403)
    await get(path).expect(200)
  }
  assert.ok(paths[base + '/admin/movies/{id}/credits'].put)
  assert.ok(paths[base + '/admin/episodes/{id}/subtitles'].put)
  assert.ok(paths[base + '/admin/notifications/{id}/schedule'].post.requestBody)
  await patch(users + member + '/role', { role: 'ADMIN' }, user).expect(403)
  await api.delete(base + '/admin/audit-logs').set('Authorization', admin).expect(404)
})

test('KPI, UTC buckets and rankings from deduplicated events', async () => {
  const session = await db.refreshSession.findFirstOrThrow({ where: { userId: member } })
  for (const bucket of [1, 2, 3]) await db.movieViewEvent.create({ data: {
    sessionId: session.id, episodeId, bucket, createdAt: new Date(+createdAt + (bucket === 3 ? 86400000 : bucket * 1800000)),
  } })
  for (const userId of [member, other]) await db.rating.create({ data: {
    movieId, userId, score: userId === member ? 6 : 10, createdAt,
  } })
  await db.comment.create({ data: { movieId, userId: other, body: 'Fixture', createdAt } })
  const url = '/admin/dashboard?from=2032-02-01T00:00:00Z&to=2032-02-02T00:00:00Z&limit=1'
  const row = (await get(url).expect(200)).body
  assert.equal(row.views, 2)
  assert.equal(row.newUsers, 1)
  assert.equal(row.comments, 1)
  assert.equal(row.ratings, 2)
  assert.equal(row.totalUsers, await db.user.count({ where: { deletedAt: null } }))
  assert.equal(row.publishedMovies, await db.movie.count({ where: { deletedAt: null, publishState: 'PUBLISHED' } }))
  assert.deepEqual(row.charts.views, [{ bucket: '2032-02-01', count: 2 }])
  assert.deepEqual(row.topViews.items, [{ id: movieId, title: movieId, count: 2 }])
  assert.deepEqual(row.topRatings.items, [{ id: movieId, title: movieId, count: 2, average: 8 }])
  assert.equal(row.genres.find((x: { id: string }) => x.id === genre).count, 1)
  assert.equal((await get(url + '&granularity=week').expect(200)).body.charts.views[0].bucket, '2032-01-26')
  assert.equal((await get(url + '&granularity=month&page=2').expect(200)).body.topViews.items.length, 0)
  await get('/admin/dashboard?from=2020-01-01T00:00:00Z&to=2022-01-01T00:00:00Z').expect(400)
})

test('moderation, review and redacted audit', async () => {
  const film = '/movies/' + movieId
  const id = (await db.comment.findFirstOrThrow({ where: { movieId } })).id
  const path = '/admin/comments/' + id
  const report = (await post('/reports', { target: 'comment', targetId: id, type: 'ABUSE', description: 'Cần xem xét' }, user).expect(201)).body
  const review = '/admin/reports/comment/' + report.id
  const movieReport = (await post('/reports', { target: 'movie', targetId: movieId, type: 'PLAYBACK',
    description: 'Lỗi phát video' }, user).expect(201)).body
  const pending = (await get('/admin/dashboard')).body.pendingReports
  const movieReview = '/admin/reports/movie/' + movieReport.id
  await patch(movieReview, { state: 'PROCESSING' }).expect(200)
  await patch(movieReview, { state: 'REJECTED' }).expect(200)
  assert.equal((await get('/admin/dashboard')).body.pendingReports, pending - 1)
  await patch(review, { state: 'RESOLVED' }).expect(409)
  await patch(review, { state: 'PROCESSING', assigneeId: member }).expect(400)
  await patch(review, { state: 'PROCESSING', assigneeId: second, adminNote: 'internalNote' }).expect(200)
  await patch(review, { state: 'RESOLVED' }).expect(200)
  await patch(review, { state: 'PROCESSING' }).expect(409)
  const safe = await get('/users/me/reports/' + report.id, user).expect(200)
  assert.doesNotMatch(safe.text, /internalNote|assigneeId/)
  await patch(path, { hidden: true }).expect(200)
  assert.equal((await get(film + '/comments')).body.total, 0)
  await patch(path, { hidden: false }).expect(200)
  assert.equal((await get(film + '/comments')).body.total, 1)
  await api.delete(base + path).set('Authorization', admin).expect(200)
  assert.equal((await get(film + '/comments')).body.total, 0)
  const rating = '/admin/ratings/' + movieId + '/' + member + '/remove'
  await patch(rating, {}).expect(400)
  await patch(rating, { reason: 'SPAM' }).expect(200)
  assert.equal((await get(film + '/rating', user)).body.ratingAverage, 10)
  const logs = await get('/admin/audit-logs?actorId=' + root).expect(200)
  assert.doesNotMatch(logs.text, /internalNote|password|email|Hash|Fixture/)
  assert.equal(logs.body.items[0].after.reason, 'SPAM')
  assert.equal(logs.body.items[0].before.score, 6)
})

test('typed settings, public redaction and maintenance recovery', async () => {
  for (const body of [{ DATABASE_URL: 'invalid' }, { LOGO: '../path' }, { FAVICON: movieId },
    { TERMS: '<script>' }, { MAINTENANCE: 'true' }, { VIDEO: { maxUploadMiB: 1025 } }]) {
    await patch(settings, body).expect(400)
  }
  await patch(settings, { MAINTENANCE: true, COMMENTS_ENABLED: false,
    VIDEO: { maxUploadMiB: 128, maxDurationSeconds: 1800, autoplayNext: true } }).expect(200)
  const safe = await api.get(base + '/settings/public').expect(200)
  assert.deepEqual(safe.body.VIDEO, { autoplayNext: true })
  assert.equal(safe.body.MAINTENANCE, true)
  await api.get(base + '/movies').expect(503)
  await api.get(base + '/health').expect(200)
  await get('/admin/movies').expect(200)
  await patch(settings, { MAINTENANCE: false }).expect(200)
  await api.get(base + '/movies').expect(200)
  await post('/movies/' + movieId + '/comments', { body: 'Hello' }, user).expect(409)
  await patch(settings, { COMMENTS_ENABLED: true }).expect(200)
})

test('scheduler, retry, concurrent delivery, cancellation and opt out', async () => {
  const scheduler = app.get(Delivery)
  const data = { key: randomUUID(), title: 'MovieX', body: 'Thử nghiệm', userIds: [member] }
  const draft = notices + '/' + (await post(notices, data).expect(201)).body.id
  await post(notices, data).expect(409)
  await patch(draft, { title: 'Thông báo' }).expect(200)
  await db.notificationPreference.create({ data: { userId: member, broadcasts: false } })
  const schedule = () => ({ scheduledAt: new Date(Date.now() + 350).toISOString() })
  await post(draft + '/schedule', schedule()).expect(200)
  await wait(450)
  await Promise.all([scheduler.tick(), scheduler.tick()])
  const failed = (await get(draft)).body
  assert.equal(failed.state, 'FAILED')
  assert.equal(failed.attempts, 1)
  await db.notificationPreference.update({ where: { userId: member }, data: { broadcasts: true } })
  const results = await Promise.all([post(draft + '/retry'), post(draft + '/retry')])
  assert.deepEqual(results.map(x => x.status).sort(), [200, 409])
  const history = (await get(draft + '/deliveries')).body
  assert.equal(history.total, 1)
  assert.equal(history.items[0].state, 'DELIVERED')
  assert.equal((await get('/users/me/notifications', user)).body.total, 1)
  await post(draft + '/cancel').expect(409)
  const create = async () => notices + '/' + (await post(notices, { ...data, key: randomUUID() }).expect(201)).body.id
  const cancelled = await create()
  await post(cancelled + '/schedule', schedule()).expect(200)
  await post(cancelled + '/cancel').expect(200)
  const due = await create()
  await post(due + '/schedule', schedule()).expect(200)
  await app.close()
  await wait(450)
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  api = request(app.getHttpServer())
  const resumed = app.get(Delivery)
  resumed.start()
  for (let i = 0; i < 30 && (await get(due)).body.state !== 'SENT'; i++) await wait(200)
  assert.equal((await get(due)).body.state, 'SENT')
  await resumed.tick()
  assert.equal((await get('/users/me/notifications', user)).body.total, 2)
  assert.equal((await get(draft)).body.attempts, 2)
  assert.equal((await get(due + '/deliveries')).body.total, 1)
  assert.equal((await get(cancelled)).body.state, 'CANCELLED')
  const audit = (await get('/admin/audit-logs?targetId=' + failed.id)).body
  assert.equal(audit.items.filter((row: {result: string}) => row.result === 'FAILED').length, 1)
  assert.equal(audit.items[0].after.delivered, 1)
  await db.notificationPreference.update({ where: { userId: member }, data: { broadcasts: false } })
  const all = (await post(notices, { key: randomUUID(), title: data.title, body: data.body }).expect(201)).body
  const sent = (await post(notices + '/' + all.id + '/send').expect(200)).body
  assert.equal(sent.state, 'SENT')
  assert.ok(sent.delivered >= 3)
  assert.equal(await db.userNotification.count({ where: { notificationId: all.id, userId: member } }), 0)
})

test('account lifecycle and session revocation', async () => {
  const path = users + other
  const old = await login(other)
  const list = await get('/admin/users?role=USER&status=ACTIVE&q=' + other).expect(200)
  assert.equal(list.body.total, 1)
  assert.doesNotMatch(list.text, /password|Hash|session|history/i)
  await patch(path + '/role', { role: 'ADMIN' }).expect(200)
  await get('/users/me', old).expect(401)
  const elevated = await login(other)
  await get(settings, elevated).expect(200)
  await patch(path + '/role', { role: 'USER' }).expect(200)
  await get(settings, elevated).expect(401)
  const fresh = await login(other)
  await patch(path + '/state', { state: 'LOCKED' }).expect(200)
  await get('/users/me', fresh).expect(401)
  await patch(path + '/state', { state: 'ACTIVE' }).expect(200)
  await get('/users/me', fresh).expect(401)
  await patch(path + '/state', { state: 'DEACTIVATED' }).expect(200)
  await patch(path + '/state', { state: 'LOCKED' }).expect(409)
  await patch(path + '/state', { state: 'ACTIVE' }).expect(200)
  await post(users + member + '/revoke').expect(200)
  await get('/users/me', user).expect(401)
})

test('simultaneous self lock and demotion preserve the last verified admin', async (t) => {
  const seeded = await db.user.findUnique({ where: { email: 'integration-admin@example.invalid' } })
  const where = { state: 'ACTIVE' as const, role: 'ADMIN' as const, verifiedAt: { not: null }, lockedAt: null, deletedAt: null }
  try {
    if (seeded) await db.user.update({ where: { id: seeded.id }, data: { role: 'USER' } })
    assert.equal(await db.user.count({ where }), 2, 'Requires isolated moviex_test without additional active admins')
    const store = app.get(AdminStore)
    const original = store.write.bind(store)
    let conflicts = 0, attempts = 0
    store.write = (actor, run, lock) => original(actor, async tx => {
      attempts++
      try {
        return await run(tx)
      } catch (error) {
        // Separate business rejection inside the callback from exhausted transaction retries.
        if (error instanceof ConflictException) conflicts++
        throw error
      }
    }, lock).catch(error => {
      if (!(error instanceof ConflictException)) {
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error.name
        t.diagnostic('race error ' + code)
      }
      throw error
    })
    const lock = () => patch(users + root + '/state', { state: 'LOCKED' })
    const demote = () => patch(users + second + '/role', { role: 'USER' }, peer)
    const order = process.env.MOVIEX_RACE_REVERSE === '1' ? [demote, lock] : [lock, demote]
    const result = await Promise.all(order.map(send => send()))
    const statuses = result.map(x => x.status)
    const count = await db.user.count({ where })
    t.diagnostic('race ' + order[0].name + ' first, HTTP ' + statuses.join('/') +
      ', attempts=' + attempts + ', domainConflicts=' + conflicts + ', active=' + count)
    assert.deepEqual(statuses.sort(), [200, 409], 'concurrent response codes')
    assert.equal(conflicts, 1, '409 must be a domain rejection')
    assert.equal(count, 1, 'committed active admin count')
    const survivor = await db.user.findFirstOrThrow({ where })
    const removed = survivor.id === root ? second : root
    assert.equal(await db.refreshSession.count({ where: { userId: removed, revokedAt: null } }), 0)
    assert.equal(await db.auditLog.count({ where: { actorId: removed, targetId: removed } }), 1)
    assert.equal(await db.auditLog.count({ where: { actorId: survivor.id, targetId: survivor.id } }), 0)
    await patch(users + survivor.id + '/state', { state: 'DEACTIVATED' }, survivor.id === root ? admin : peer).expect(409)
    await get(settings, survivor.id === root ? peer : admin).expect(401)
    await get(settings, survivor.id === root ? admin : peer).expect(200)
  } finally {
    if (seeded) await db.user.update({ where: { id: seeded.id }, data: { role: seeded.role, updatedAt: seeded.updatedAt } })
  }
})
