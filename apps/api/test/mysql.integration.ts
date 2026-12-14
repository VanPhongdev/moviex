import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { config } from 'dotenv'
import bcrypt from 'bcrypt'
import request from 'supertest'
import { createClient } from '../src/database/client.js'
import { seed } from '../prisma/catalog.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const email = 'integration-admin@example.invalid'
const movieId = 'demo-movie-0'
const episodeId = movieId + '-episode-0'

before(async () => {
  const [row] = await db.$queryRaw<{name: string, version: string}[]>`SELECT DATABASE() AS name, VERSION() AS version`
  assert.equal(row.name, 'moviex_test')
  assert.match(row.version, /^8\./)
})
after(async () => db.$disconnect())

test('seed twice preserves counts, admin password and playable structure', async () => {
  const password = randomUUID()
  const existing = await db.user.findUnique({ where: { email } })
  await seed(db, email, password)
  const admin = await db.user.findUniqueOrThrow({ where: { email } })
  assert.equal(admin.role, 'ADMIN')
  assert.ok(admin.verifiedAt)
  if (!existing) assert.ok(await bcrypt.compare(password, admin.passwordHash))
  const counts = () => Promise.all([
    db.movie.count(), db.season.count(), db.episode.count(), db.genre.count(), db.country.count(),
    db.person.count(), db.credit.count(), db.movieGenre.count(), db.movieCountry.count(),
    db.banner.count(), db.systemSetting.count(), db.user.count(),
  ])
  const first = await counts()
  await seed(db, email, randomUUID())
  assert.deepEqual(await counts(), first)
  const again = await db.user.findUniqueOrThrow({ where: { email } })
  assert.ok(admin.passwordHash === again.passwordHash)
  const movies = await db.movie.findMany({
    where: { id: { startsWith: 'demo-movie-' } },
    include: { genres: true, countries: true, credits: true,
      seasons: { include: { episodes: { include: { sources: true } } } } },
  })
  assert.equal(movies.length, 12)
  assert.equal(movies.filter(m => m.publishState === 'DRAFT').length, 2)
  assert.equal(movies.filter(m => m.kind === 'TV_SERIES').length, 4)
  for (const movie of movies) {
    assert.ok(movie.genres.length && movie.countries.length && movie.credits.length === 2)
    assert.equal(movie.seasons.length, 1)
    const season = movie.seasons[0]
    assert.equal(season.kind, movie.kind)
    assert.equal(season.number, movie.kind === 'MOVIE' ? 0 : 1)
    assert.deepEqual(season.episodes.map(e => e.number).sort(), movie.kind === 'MOVIE' ? [0] : [1, 2, 3])
    assert.ok(season.episodes.every(e => e.kind === movie.kind && !e.sources.length && e.publishState === 'DRAFT'))
  }
})

test('foreign keys, unique assignments, checks and idempotency on MySQL', async () => {
  const rollback = new Error('rollback test fixture')
  await assert.rejects(db.$transaction(async tx => {
    const userId = randomUUID()
    await tx.user.create({ data: {
      id: userId, email: userId + '@example.invalid', displayName: 'Fixture',
      passwordHash: await bcrypt.hash(randomUUID(), 10),
    } })
    const missing = randomUUID()
    const rating = (id: string, score = 7) => tx.rating.create({ data: { userId, movieId: id, score } })
    const bookmark = (id: string) => tx.bookmark.create({ data: { userId, movieId: id } })
    const history = (id: string) => tx.watchHistory.create({ data: {
      userId, episodeId: id, seconds: 5, durationSeconds: 10, percent: 50,
    } })
    for (const fn of [rating, bookmark, history]) {
      await assert.rejects(fn(missing), { code: 'P2003' })
    }
    await assert.rejects(rating(movieId, 11), /rating_range|3819/)
    await assert.rejects(rating(movieId, 0), /rating_range|3819/)
    await assert.rejects(tx.episode.create({ data: {
      seasonId: movieId + '-season', kind: 'MOVIE', number: 1, title: 'Invalid',
    } }), /episode_number|3819/)
    await assert.rejects(tx.episode.create({ data: {
      seasonId: movieId + '-season', kind: 'TV_SERIES', number: 1, title: 'Invalid',
    } }), { code: 'P2003' })
    const notice = () => tx.notification.create({ data: {
      idempotencyKey: userId, title: 'Fixture', body: 'Fixture', type: 'BROADCAST', audience: 'ALL',
    } })
    const notification = await notice()
    await assert.rejects(notice(), { code: 'P2002' })
    const delivery = () => tx.userNotification.create({ data: { userId, notificationId: notification.id } })
    for (const create of [() => rating(movieId), () => bookmark(movieId), () => history(episodeId), delivery]) {
      await create()
      await assert.rejects(create(), { code: 'P2002' })
    }
    const parent = await tx.comment.create({ data: { movieId, userId, body: 'Parent' } })
    await assert.rejects(tx.comment.create({ data: {
      userId, movieId: 'demo-movie-1', parentId: parent.id, body: 'Invalid reply',
    } }), { code: 'P2003' })
    const tokenHash = createHash('sha256').update(randomUUID()).digest('hex')
    const expiresAt = new Date(Date.now() + 60000)
    const session = await tx.refreshSession.create({ data: { userId, tokenHash, familyId: userId, expiresAt } })
    const asset = await tx.mediaAsset.create({ data: {
      kind: 'VIDEO', storageKey: randomUUID(), sizeBytes: 1n, mime: 'video/mp4',
    } })
    const view = () => tx.movieViewEvent.create({ data: { sessionId: session.id, episodeId, bucket: 1 } })
    const job = () => tx.transcodeJob.create({ data: { episodeId, inputId: asset.id, idempotencyKey: userId } })
    const operation = () => tx.idempotencyRequest.create({ data: {
      userId, operation: 'fixture', idempotencyKey: userId, payloadHash: tokenHash, expiresAt,
    } })
    for (const insert of [view, job, operation]) {
      await insert()
      await assert.rejects(insert(), { code: 'P2002' })
    }
    await assert.rejects(tx.user.delete({ where: { id: userId } }), { code: 'P2003' })
    throw rollback
  }), error => error === rollback)
})

test('real Nest readiness reads migrated MySQL', async () => {
  const { createApp } = await import('../src/app.js')
  const app = await createApp()
  try {
    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200, { status: 'ok' })
  } finally {
    await app.close()
  }
})

test('ERD tables and relations match information_schema', async () => {
  const erd = readFileSync('../../docs/DB_ERD.puml', 'utf8')
  const tables = await db.$queryRaw<{name:string}[]>`
    SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'`
  const keys = await db.$queryRaw<{name:string}[]>`
    SELECT CONSTRAINT_NAME AS name FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()`
  assert.deepEqual([...erd.matchAll(/^entity (\w+) /gm)].map(m => m[1].toLowerCase()).sort(),
    tables.map(t => t.name.toLowerCase()).sort())
  assert.deepEqual([...erd.matchAll(/ : (\w+_fkey)$/gm)].map(m => m[1].toLowerCase()).sort(),
    keys.map(k => k.name.toLowerCase()).sort())
})
