import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { config } from 'dotenv'
import bcrypt from 'bcrypt'
import request from 'supertest'
import { createClient } from '../src/database/client.js'
import { seed } from '../prisma/catalog.js'
import { ranking } from '../src/modules/catalog/movies/ranking.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const tag = 'fixture-' + randomUUID()
const password = randomUUID()
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const adminId = randomUUID()
const viewerId = randomUUID()
const assetId = randomUUID()
const base = '/api/v1'
let app: INestApplication
let api: ReturnType<typeof request>
let admin: string
let viewer: string
let verifiedDb = false

const create = (path: string, data = {}) => api.post(base + '/admin/' + path).auth(admin, { type: 'bearer' }).send(data)
const edit = (path: string, data: object) => api.patch(base + '/admin/' + path).auth(admin, { type: 'bearer' }).send(data)
const remove = (path: string) => api.delete(base + '/admin/' + path).auth(admin, { type: 'bearer' })
const read = (path: string) => api.get(base + '/' + path)
const inspect = (path: string) => read('admin/' + path).auth(admin, { type: 'bearer' })
const input = (slug: string) => ({
  title: 'Chuyến đò ' + slug, slug, kind: 'MOVIE', language: 'vi', synopsis: 'Phim thử nghiệm',
  ageRating: 'P', releaseYear: 2025, releaseDate: '2025-02-28', quality: 'HD', releaseStatus: 'COMPLETED',
})

before(async () => {
  const [row] = await db.$queryRaw<{name:string}[]>`SELECT DATABASE() AS name`
  assert.equal(row.name, 'moviex_test')
  verifiedDb = true
  // node:test can run this file before mysql.integration on a freshly migrated database.
  await seed(db)
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  api = request(app.getHttpServer())
  const passwordHash = await bcrypt.hash(password, 10)
  async function login(id: string, role: 'ADMIN' | 'USER') {
    const email = id + '@example.invalid'
    await db.user.create({ data: { id, email, role, verifiedAt: new Date(), displayName: 'Fixture', passwordHash } })
    return (await api.post(base + '/auth/login').set('Origin', origin).send({ email, password }).expect(200)).body.accessToken
  }
  admin = await login(adminId, 'ADMIN')
  viewer = await login(viewerId, 'USER')
})

after(async () => {
  await app?.close()
  if (verifiedDb) {
    const users = [adminId, viewerId]
    await db.$transaction(async tx => {
      const movies = await tx.movie.findMany({ where: { slug: { startsWith: tag } }, select: { id: true } })
      const owned = { movieId: { in: movies.map(m => m.id) } }
      await tx.movieViewEvent.deleteMany({ where: { session: { userId: { in: users } } } })
      await tx.rating.deleteMany({ where: owned })
      await tx.episode.deleteMany({ where: { season: owned } })
      await tx.season.deleteMany({ where: owned })
      await tx.banner.deleteMany({ where: owned })
      await tx.credit.deleteMany({ where: owned })
      await tx.movieGenre.deleteMany({ where: owned })
      await tx.movieCountry.deleteMany({ where: owned })
      await tx.movie.deleteMany({ where: { id: owned.movieId } })
      await tx.person.deleteMany({ where: { name: { startsWith: tag } } })
      await tx.genre.deleteMany({ where: { slug: { startsWith: tag } } })
      await tx.country.deleteMany({ where: { slug: { startsWith: tag } } })
      await tx.mediaAsset.deleteMany({ where: { id: assetId } })
      await tx.auditLog.deleteMany({ where: { actorId: adminId } })
      await tx.refreshSession.deleteMany({ where: { userId: { in: users } } })
      await tx.user.deleteMany({ where: { id: { in: users } } })
    }, { timeout: 20000 })
  }
  await db.$disconnect()
})

test('admin guards, strict input, indexed query plan and OpenAPI', async () => {
  for (const resource of ['movies', 'genres', 'countries', 'people', 'banners', 'seasons', 'episodes']) {
    await read('admin/' + resource).expect(401)
    await read('admin/' + resource).auth(viewer, { type: 'bearer' }).expect(403)
    await inspect(resource + '?limit=1').expect(200)
  }
  await api.post(base + '/admin/movies').auth(viewer, { type: 'bearer' }).send(input(tag)).expect(403)
  for (const query of ['limit=101', 'page=0', 'sort=invalid', 'year=2025.2', 'publishState=DRAFT', 'kind=BAD']) {
    await read('movies?' + query).expect(400)
  }
  for (const field of [{ slug: 'trending' }, { releaseDate: '2025-02-30' }, { durationSeconds: 0 },
    { quality: 'unknown' }, { ageRating: 'wrong' }, { trailerId: 'https://example.org' },
    { posterId: assetId }, { publishState: 'PUBLISHED' }, { genreIds: ['bad'] }, { credits: [null] }]) {
    await create('movies', { ...input(tag), ...field }).expect(400)
  }
  assert.equal(await db.movie.count({ where: { slug: tag } }), 0)
  const { rows } = ranking({ page: 1, limit: 5, genre: 'demo-genre-0', sort: 'rating' }, 'all')
  const plan = await db.$queryRaw<{table:string, possible_keys:string | null}[]>`EXPLAIN ${rows}`
  assert.ok(plan.some(p => p.possible_keys?.includes('MovieGenre')))
  const spec = await api.get('/api/docs-json').expect(200)
  assert.ok(spec.body.paths[base + '/admin/movies'].post.requestBody)
  assert.ok(spec.body.paths[base + '/movies'].get.parameters.some((p: {name:string}) => p.name === 'limit'))
})

test('catalog lifecycle, private metadata, relationships, windows and audit atomicity', async () => {
  const label = { slug: tag, name: tag }
  const genre = (await create('genres', label).expect(201)).body
  const country = (await create('countries', label).expect(201)).body
  const person = (await create('people', { name: tag + 'actor', nationalityId: country.id }).expect(201)).body
  await edit('people/' + person.id, { bio: 'Tiểu sử' }).expect(200)
  const credits = [{ personId: person.id, role: 'ACTOR', characterName: 'An' }, { personId: person.id, role: 'DIRECTOR' }]
  const data = { ...input(tag), featured: true, originalTitle: tag + 'Original',
    genreIds: [genre.id, 'demo-genre-0'], countryIds: [country.id], credits }
  const movie = (await create('movies', data).expect(201)).body
  const path = 'movies/' + movie.id
  const season = movie.seasons[0]
  assert.equal(season.number, 0)
  assert.equal(season.episodes.length, 1)
  assert.equal(season.episodes[0].number, 0)
  await create('movies', data).expect(409)
  await edit(path, { slug: tag + 'changed' }).expect(400)
  await edit(path, { kind: 'TV_SERIES' }).expect(400)
  await create('seasons', { movieId: movie.id, title: tag, number: 1 }).expect(409)
  await remove('episodes/' + season.episodes[0].id).expect(409)
  await remove('seasons/' + season.id).expect(409)
  await remove('genres/' + genre.id).expect(409)
  await remove('countries/' + country.id).expect(409)
  await remove('people/' + person.id).expect(409)
  await edit(path, { genreIds: [], credits: [{ personId: randomUUID(), role: 'WRITER' }] }).expect(400)
  const preview = (await inspect(path + '/preview').expect(200)).body
  assert.equal(preview.genres.length, 2)
  assert.equal(preview.publishState, 'DRAFT')
  await read('admin/' + path + '/preview').auth(viewer, { type: 'bearer' }).expect(403)
  await api.put(base + '/admin/' + path + '/credits').auth(admin, { type: 'bearer' }).send({ credits }).expect(200)
  const banner = { movieId: movie.id, position: 0, enabled: true, title: tag, activeFrom: '2020-01-01T00:00:00Z' }
  await create('banners', banner).expect(400)
  const publicPath = 'movies/' + tag
  async function hidden() {
    await read(publicPath).expect(404)
    await read(publicPath + '/related').expect(404)
    await read(path + '/seasons').expect(404)
    for (const route of ['movies', 'movies/latest', 'movies/trending', 'movies/featured', 'movies/search', 'movies/suggestions']) {
      const result = await read(route).query({ q: tag }).expect(200)
      assert.equal(result.body.total, 0)
    }
    const related = await read('movies/demo-movie-0/related').expect(200)
    assert.ok(!related.text.includes(tag))
    assert.ok(!(await read('banners/active').expect(200)).text.includes(tag))
  }
  await hidden()
  await edit(path, { durationSeconds: 100 }).expect(200)
  await create(path + '/publish').expect(200)
  const detail = await read(publicPath).auth(viewer, { type: 'bearer' }).expect(200)
  assert.equal(detail.body.playable, false)
  assert.equal(detail.body.feature, null)
  assert.equal(detail.body.credits.length, 2)
  assert.equal(detail.body.releaseDate, '2025-02-28')
  assert.ok(!/storageKey|sources|passwordHash|deletedAt|userId/.test(detail.text))
  await db.mediaAsset.create({ data: {
    id: assetId, kind: 'POSTER', storageKey: tag + '/private', mime: 'image/png', sizeBytes: 8n,
  } })
  await edit(path, { posterId: assetId }).expect(400)
  await db.movie.update({ where: { id: movie.id }, data: { posterId: assetId } })
  assert.equal((await read(publicPath).expect(200)).body.posterId, null)
  await edit(path, { posterId: null }).expect(200)
  for (const q of [tag + 'actor', tag + 'Original', 'Chuyến đò ' + tag]) {
    const response = await read('movies/search').query({
      q, genre: tag + ',demo-genre-0', country: tag, quality: 'HD',
      year: 2025, releaseStatus: 'COMPLETED', kind: 'MOVIE',
    }).expect(200)
    assert.equal(response.body.total, 1)
    assert.equal(response.body.items.length, 1)
  }
  assert.equal((await read('movies').query({ q: tag, year: 2020 }).expect(200)).body.total, 0)
  assert.ok((await read('movies/demo-movie-0/related').expect(200)).text.includes(tag))
  const b = (await create('banners', banner).expect(201)).body
  const bp = 'banners/' + b.id
  const active = async () => (await read('banners/active').expect(200)).text.includes(tag)
  assert.ok(await active())
  await edit(bp, { activeTo: '2019-01-01T00:00:00Z' }).expect(400)
  await edit(bp, { activeTo: '2021-01-01T00:00:00Z' }).expect(200)
  assert.ok(!await active())
  await edit(bp, { activeFrom: '2099-01-01T00:00:00Z', activeTo: null }).expect(200)
  assert.ok(!await active())
  await edit(bp, { activeFrom: banner.activeFrom, position: 2 }).expect(200)
  await remove(bp).expect(200)
  await create(bp + '/restore').expect(200)
  assert.ok(!await active())
  await edit(bp, { enabled: true }).expect(200)
  await create(path + '/unpublish').expect(200)
  await hidden()
  await create(path + '/publish').expect(200)
  await remove(path).expect(200)
  await hidden()
  await create(path + '/restore').expect(200)
  await hidden()
  const logs = await db.auditLog.findMany({ where: { actorId: adminId, targetId: movie.id } })
  assert.equal(logs.filter(l => l.action === 'catalog.create').length, 1)
  assert.equal(logs.filter(l => l.action === 'catalog.update').length, 3)
  assert.ok(logs.every(l => JSON.stringify(l.metadata).includes('"SUCCESS"')))
  assert.ok(!/storageKey|description|email|password|synopsis/i.test(JSON.stringify(logs)))
})

test('series hierarchy, ordering, soft delete, metadata publication and pending sources', async () => {
  const slug = tag + '-tv'
  const movie = (await create('movies', { ...input(slug), kind: 'TV_SERIES' }).expect(201)).body
  assert.equal(movie.seasons.length, 0)
  const path = 'movies/' + movie.id
  const seasonData = { movieId: movie.id, number: 1, title: 'Mùa 1' }
  await create('seasons', { ...seasonData, number: 0 }).expect(400)
  const season = (await create('seasons', seasonData).expect(201)).body
  const sp = 'seasons/' + season.id
  await create('seasons', seasonData).expect(409)
  await edit(sp, { number: 2 }).expect(200)
  await edit(sp, { movieId: 'demo-movie-1' }).expect(400)
  const episodeData = { seasonId: season.id, number: 1, title: 'Tập 1' }
  await create('episodes', { ...episodeData, movieId: 'demo-movie-1' }).expect(400)
  const episode = (await create('episodes', episodeData).expect(201)).body
  const ep = 'episodes/' + episode.id
  const second = (await create('episodes', { ...episodeData, number: 2 }).expect(201)).body
  const order = (episodeIds: string[]) => api.put(base + '/admin/' + sp + '/episodes/order')
    .auth(admin, { type: 'bearer' }).send({ episodeIds })
  await order([second.id, 'demo-movie-1-episode-1']).expect(400)
  await order([episode.id, episode.id]).expect(400)
  const swapped = (await order([second.id, episode.id]).expect(200)).body
  assert.deepEqual(swapped.episodes, [{ id: second.id, number: 1 }, { id: episode.id, number: 2 }])
  await order([episode.id, second.id]).expect(200)
  await edit(ep, { number: 2 }).expect(409)
  await edit(ep, { number: 3, airDate: '2025-06-01' }).expect(200)
  await edit(ep, { seasonId: 'demo-movie-1-season' }).expect(400)
  await create(ep + '/publish').expect(409)
  await create(path + '/publish').expect(200)
  assert.equal((await read(path + '/seasons').expect(200)).body.total, 0)
  await read(sp + '/episodes').expect(404)
  await create(sp + '/publish').expect(200)
  assert.equal((await read(path + '/seasons').expect(200)).body.items[0].number, 2)
  assert.equal((await read(sp + '/episodes').expect(200)).body.total, 0)
  const detail = (await read('movies/' + slug).expect(200)).body
  assert.deepEqual(detail.seasons[0].episodes, [])
  await remove(ep).expect(200)
  await create(ep + '/restore').expect(200)
  await remove(sp).expect(200)
  await read(sp + '/episodes').expect(404)
  await create(sp + '/restore').expect(200)
  await create(sp + '/publish').expect(200)
  await create(path + '/unpublish').expect(200)
  await read(sp + '/episodes').expect(404)
  await read(path + '/seasons').expect(404)
})

test('stable pagination and ranks use real events and active ratings', async () => {
  const q = tag + '-rank'
  const createRank = async (index: number) => {
    const movie = (await create('movies', input(q + index)).expect(201)).body
    await create('movies/' + movie.id + '/publish').expect(200)
    return movie
  }
  const a = await createRank(1)
  const b = await createRank(2)
  const ids = [a.id, b.id].sort().reverse()
  await db.movie.updateMany({ where: { id: { in: ids } }, data: { publishedAt: new Date('2024-01-01') } })
  for (const page of [1, 2, 3]) {
    const result = (await read('movies/trending').query({ q, page, limit: 1 }).expect(200)).body
    assert.equal(result.total, 2)
    assert.equal(result.totalPages, 2)
    assert.equal(result.items[0]?.id, ids[page - 1])
  }
  await db.rating.createMany({ data: [
    { movieId: a.id, userId: adminId, score: 2 },
    { movieId: a.id, userId: viewerId, score: 10, deletedAt: new Date() },
    { movieId: b.id, userId: viewerId, score: 8 },
  ] })
  const session = await db.refreshSession.findFirstOrThrow({ where: { userId: viewerId } })
  await db.movieViewEvent.createMany({ data: [
    { sessionId: session.id, episodeId: a.seasons[0].episodes[0].id, bucket: 1 },
    { sessionId: session.id, episodeId: b.seasons[0].episodes[0].id, bucket: 1, createdAt: new Date('2020-01-01') },
    { sessionId: session.id, episodeId: b.seasons[0].episodes[0].id, bucket: 2, createdAt: new Date('2020-01-02') },
  ] })
  const popular = (await read('movies').query({ q, sort: 'popular' }).expect(200)).body
  assert.equal(popular.items[0].id, b.id)
  assert.equal(popular.items[0].views, 2)
  const trending = (await read('movies/trending').query({ q }).expect(200)).body
  assert.equal(trending.items[0].id, a.id)
  const rated = (await read('movies').query({ q, sort: 'rating' }).expect(200)).body
  assert.equal(rated.items[0].id, b.id)
  assert.equal(rated.items[1].ratingAverage, 2)
  assert.equal(rated.items[1].ratingCount, 1)
  for (let i = 3; i <= 12; i++) await createRank(i)
  await create('movies', input(q + 'draft')).expect(201)
  const top = (await read('movies/trending').query({ q, limit: 10 }).expect(200)).body
  const browse = (await read('movies/trending').query({ q, limit: 18 }).expect(200)).body
  const adminPage = (await inspect('movies').query({ q, limit: 3, page: 2 }).expect(200)).body
  assert.equal(adminPage.items.length, 3)
  assert.equal(adminPage.total, 13)
  const hydrate = (await inspect('movies').query({ ids: [a.id, b.id].join(',') }).expect(200)).body
  assert.equal(hydrate.total, 2)
  assert.equal(browse.total, 12)
  assert.equal(top.items.length, 10)
  assert.deepEqual(top.items, browse.items.slice(0, 10))
})

test('unreferenced dictionaries support update, delete, and restore', async () => {
  for (const resource of ['genres', 'countries', 'people']) {
    const name = tag + '-unused'
    const data = resource === 'people' ? { name } : { name, slug: name }
    const item = (await create(resource, data).expect(201)).body
    const path = resource + '/' + item.id
    await edit(path, { name: name + '-updated' }).expect(200)
    await remove(path).expect(200)
    assert.equal((await read(resource).query({ q: name }).expect(200)).body.total, 0)
    await create(path + '/restore').expect(200)
    assert.equal((await read(resource).query({ q: name }).expect(200)).body.total, 1)
  }
})
