import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import bcrypt from 'bcrypt'
import { config } from 'dotenv'
import { createClient } from '../src/database/client.js'
import { release } from '../src/modules/activity/events.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const base = '/api/v1'
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const first = randomUUID(), other = randomUUID(), adminId = randomUUID()
const movie = randomUUID(), related = randomUUID(), draft = randomUUID(), genre = randomUUID()
const password = randomUUID()
const me = '/users/me'
const favorites = me + '/bookmarks'
const inbox = me + '/notifications'
const film = '/movies/' + movie
const comments = film + '/comments'
let a: string, b: string, admin: string
let api: ReturnType<typeof request>
let app: INestApplication
let checked = false
const get = (path: string, auth = a) => api.get(base + path).set('Authorization', auth)
const put = (path: string, auth = a, body = {}) => api.put(base + path).set('Authorization', auth).send(body)
const post = (path: string, auth = a, body = {}) => api.post(base + path).set('Authorization', auth).send(body)
const patch = (path: string, auth = a, body = {}) => api.patch(base + path).set('Authorization', auth).send(body)
const remove = (path: string, auth = a) => api.delete(base + path).set('Authorization', auth)
const login = async (id: string) => 'Bearer ' + (await api.post(base + '/auth/login').set('Origin', origin)
  .send({ email: id + '@example.invalid', password }).expect(200)).body.accessToken

before(async () => {
  const [result] = await db.$queryRaw<{name: string}[]>`SELECT DATABASE() AS name`
  assert.equal(result.name, 'moviex_test')
  checked = true
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  api = request(app.getHttpServer())
  const passwordHash = await bcrypt.hash(password, 10)
  for (const id of [first, other, adminId]) await db.user.create({ data: {
    id, email: id + '@example.invalid', passwordHash, displayName: 'Thành viên', verifiedAt: new Date(),
    role: id === adminId ? 'ADMIN' : 'USER',
  } })
  a = await login(first)
  b = await login(other)
  admin = await login(adminId)
  await db.genre.create({ data: { id: genre, name: genre, slug: genre } })
  for (const id of [movie, related, draft]) await db.movie.create({ data: {
    id, title: 'Trăng ' + id, slug: id, kind: 'TV_SERIES', ageRating: 'P', language: 'vi', releaseYear: 2024,
    publishState: id === draft ? 'DRAFT' : 'PUBLISHED', publishedAt: id === draft ? null : new Date(),
    synopsis: 'Fixture', genres: { create: { genreId: genre } },
  } })
})

after(async () => {
  await app?.close()
  if (checked) {
    const userId = { in: [first, other, adminId] }
    const movieId = { in: [movie, related, draft] }
    await db.$transaction(async tx => {
      await tx.userNotification.deleteMany({ where: { userId } })
      await tx.notification.deleteMany({ where: { movieId } })
      await tx.notificationPreference.deleteMany({ where: { userId } })
      await tx.movieReport.deleteMany({ where: { reporterId: userId } })
      await tx.commentReport.deleteMany({ where: { reporterId: userId } })
      await tx.comment.deleteMany({ where: { movieId, parentId: { not: null } } })
      await tx.comment.deleteMany({ where: { movieId } })
      await tx.rating.deleteMany({ where: { movieId } })
      await tx.bookmark.deleteMany({ where: { movieId } })
      await tx.movieGenre.deleteMany({ where: { movieId } })
      await tx.movie.deleteMany({ where: { id: movieId } })
      await tx.genre.deleteMany({ where: { id: genre } })
      await tx.auditLog.deleteMany({ where: { actorId: adminId } })
      await tx.refreshSession.deleteMany({ where: { userId } })
      await tx.user.deleteMany({ where: { id: userId } })
    })
  }
  await db.$disconnect()
})

test('guest, locked account, Swagger and trending fallback', async () => {
  for (const path of [favorites, inbox, me + '/history', me + '/recommendations', film + '/rating']) {
    await api.get(base + path).expect(401)
  }
  await api.post(base + comments).expect(401)
  await db.user.update({ where: { id: other }, data: { lockedAt: new Date() } })
  await get(inbox, b).expect(401)
  await put(favorites + '/' + movie, b).expect(401)
  await db.user.update({ where: { id: other }, data: { lockedAt: null } })
  const cold = (await get(me + '/recommendations').expect(200)).body
  const trending = (await api.get(base + '/movies/trending').expect(200)).body
  assert.deepEqual(cold, trending)
  const paths = (await api.get('/api/docs-json').expect(200)).body.paths
  assert.ok(paths[base + me + '/history/{episodeId}'].put.requestBody)
  assert.ok(paths[base + '/reports'].post.requestBody)
})

test('concurrent bookmarks, ownership, filters and resume on a second login', async () => {
  const path = favorites + '/' + movie
  await put(favorites + '/' + draft).expect(404)
  await Promise.all([put(path).expect(200), put(path).expect(200)])
  await remove(path, b).expect(200)
  const batch = (movieIds: string[], auth = a) => api.post(base + favorites + '/status').set('Authorization', auth).send({ movieIds })
  await batch([]).expect(400)
  await batch(Array(51).fill(movie)).expect(400)
  await batch(['bad id']).expect(400)
  await api.post(base + favorites + '/status').send({ movieIds: [movie] }).expect(401)
  for (const auth of [a, b]) {
    const result = await batch([movie, movie, draft], auth).expect(200)
    assert.deepEqual(result.body.items, [{ movieId: movie, saved: auth === a }])
  }
  assert.equal((await get(path, b)).body.bookmarked, false)
  assert.equal((await get(path, await login(first))).body.bookmarked, true)
  assert.equal((await get(favorites + '?genre=' + genre + '&q=Trăng&kind=TV_SERIES&sort=rating&limit=1').expect(200)).body.total, 1)
  assert.equal((await get(favorites + '?kind=MOVIE')).body.total, 0)
  await get(favorites + '?userId=' + other).expect(400)
  const picks = (await get(me + '/recommendations?limit=2').expect(200)).body
  assert.deepEqual(new Set(picks.items.map((item: {id: string}) => item.id)), new Set([movie, related]))
  await remove(path).expect(200)
  await remove(path).expect(200)
  assert.equal((await get(path)).body.bookmarked, false)
})

test('rating bounds, one score per user, public aggregate and catalog integration', async () => {
  const path = film + '/rating'
  for (const data of [{ score: 0 }, { score: 11 }, { score: 1.5 }, { score: 8, ratingAverage: 10 }]) {
    await put(path, a, data).expect(400)
  }
  await put('/movies/' + draft + '/rating', a, { score: 8 }).expect(404)
  await Promise.all([put(path, a, { score: 7 }).expect(200), put(path, a, { score: 7 }).expect(200)])
  await put(path, a, { score: 10 }).expect(200)
  await put(path, b, { score: 5 }).expect(200)
  assert.deepEqual((await get(path)).body, { score: 10, ratingAverage: 7.5, ratingCount: 2 })
  const ratings = await api.get(base + path + 's').expect(200)
  assert.equal(ratings.body.total, 2)
  assert.ok(!/email|userId|password/.test(ratings.text))
  assert.equal((await api.get(base + film).expect(200)).body.ratingAverage, 7.5)
  assert.deepEqual((await remove(path, b)).body, { score: null, ratingAverage: 10, ratingCount: 1 })
  await remove(path).expect(200)
  assert.equal((await get(path)).body.ratingAverage, null)
  await put(path, a, { score: 1 }).expect(200)
  await get(me + '/recommendations').expect(200)
  await remove(path).expect(200)
})

test('release fan-out, unpublish policy, preferences, ownership and deduplication', async () => {
  await put(favorites + '/' + movie).expect(200)
  await put(favorites + '/' + movie, b).expect(200)
  await patch(me + '/preferences', b, { releases: false }).expect(200)
  const publish = (action: string) => post('/admin' + film + '/' + action, admin).expect(200)
  await publish('unpublish')
  assert.equal((await get(favorites)).body.total, 0)
  await get(favorites + '/' + movie).expect(404)
  await api.get(base + comments).expect(404)
  assert.ok(!(await get(me + '/recommendations')).text.includes(movie))
  await publish('publish')
  await publish('publish')
  const notice = (await get(inbox).expect(200)).body.items[0]
  assert.equal(notice.type, 'RELEASE')
  assert.equal((await get(inbox, b)).body.total, 0)
  const path = inbox + '/' + notice.id
  await patch(path + '/read', b).expect(404)
  await remove(path, b).expect(204)
  assert.equal((await get(inbox + '/unread-count')).body.unread, 1)
  const read = (await patch(path + '/read').expect(200)).body
  assert.deepEqual((await patch(path + '/read')).body, read)
  await remove(path).expect(204)
  await publish('unpublish')
  await publish('publish')
  assert.equal((await get(inbox)).body.total, 0)
  assert.equal(await db.notification.count({ where: { movieId: movie } }), 1)
  await patch(me + '/preferences', b, { releases: true }).expect(200)
  await put(favorites + '/' + related).expect(200)
  await put(favorites + '/' + related, b).expect(200)
  await post('/admin/movies/' + related + '/unpublish', admin).expect(200)
  await post('/admin/movies/' + related + '/publish', admin).expect(200)
  const shared = (await get(inbox)).body.items[0].id
  await remove(inbox + '/' + shared).expect(204)
  assert.equal((await get(inbox, b)).body.items[0].id, shared)
  assert.equal((await get(inbox + '/unread-count', b)).body.unread, 1)
})

test('plain text, same-film replies, ownership, moderation visibility, reports and inbox', async () => {
  for (const body of [' ', '<script>', 'x'.repeat(1501)]) await post(comments, a, { body }).expect(400)
  await post(comments, a, { body: 'text', hiddenAt: null }).expect(400)
  const parent = (await post(comments, a, { body: ' Xin chào ' }).expect(201)).body
  const path = '/comments/' + parent.id
  assert.equal(parent.body, 'Xin chào')
  await patch(path, b, { body: 'abc' }).expect(404)
  await remove(path, b).expect(404)
  await patch(path, a, { body: 'Đã sửa' }).expect(200)
  const input = { parentId: parent.id, body: 'Phản hồi' }
  await post('/movies/' + related + '/comments', b, input).expect(400)
  await post(comments, b, input).expect(201)
  await patch(me + '/preferences', a, { replies: false }).expect(200)
  await post(comments, b, input).expect(201)
  const visible = await api.get(base + comments + '?limit=2').expect(200)
  assert.equal(visible.body.total, 3)
  assert.ok(!/email|userId|deletedAt|hiddenAt|password/.test(visible.text))
  assert.equal((await get(inbox + '/unread-count')).body.unread, 1)
  assert.equal((await post(inbox + '/read-all')).body.count, 1)
  assert.equal((await post(inbox + '/read-all')).body.count, 0)
  for (const target of ['movie', 'comment']) {
    const report = { target, targetId: target === 'movie' ? movie : parent.id, type: 'ABUSE', description: 'Kiểm tra' }
    const results = await Promise.all([post('/reports', b, report), post('/reports', b, report)])
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
    const id = results.find(r => r.status === 201)!.body.id
    await get(me + '/reports/' + id).expect(404)
    const mine = await get(me + '/reports/' + id, b).expect(200)
    assert.ok(!/adminNote|assigneeId|reporterId/.test(mine.text))
  }
  assert.equal((await get(me + '/stats')).body.comments, 1)
  await db.comment.update({ where: { id: parent.id }, data: { hiddenAt: new Date() } })
  assert.equal((await api.get(base + comments)).body.total, 0)
  await post(comments, b, input).expect(400)
  await patch(path, a, { body: 'abc' }).expect(404)
  await remove(path).expect(204)
  assert.equal((await get(me + '/comments')).body.total, 0)
})

test('release pagination delivers exactly once across the 500 recipient boundary', async () => {
  const rollback = new Error('rollback test fixtures')
  const passwordHash = await bcrypt.hash(randomUUID(), 10)
  const ids = Array.from({ length: 501 }, () => randomUUID())
  await assert.rejects(db.$transaction(async tx => {
    await tx.movie.update({ where: { id: draft }, data: { publishState: 'PUBLISHED', publishedAt: new Date() } })
    await tx.user.createMany({ data: ids.map(id => ({
      id, email: id + '@example.invalid', passwordHash, verifiedAt: new Date(), displayName: 'Fixture',
    })) })
    await tx.bookmark.createMany({ data: ids.map(userId => ({ userId, movieId: draft })) })
    await release(tx, draft)
    await release(tx, draft)
    const notice = await tx.notification.findUniqueOrThrow({ where: { idempotencyKey: 'movie:' + draft } })
    assert.equal(await tx.userNotification.count({ where: {
      notificationId: notice.id, userId: { in: ids }, state: 'DELIVERED',
    } }), 501)
    throw rollback
  }, { timeout: 30000 }), error => error === rollback)
  assert.equal(await db.user.count({ where: { id: { in: ids } } }), 0)
})

test('comment creation throttles each authenticated owner', async () => {
  for (let i = 0; i < 12; i++) await post(comments, admin, { body: 'Bình luận ' + i }).expect(201)
  await post(comments, admin, { body: 'Giới hạn' }).expect(429)
  await post(comments, b, { body: 'Được phép' }).expect(201)
})
