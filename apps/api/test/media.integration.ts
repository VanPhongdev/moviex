import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { randomUUID } from 'node:crypto'
import { readFile, unlink, symlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import { config } from 'dotenv'
import bcrypt from 'bcrypt'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { chromium } from 'playwright-core'
import { pattern, caption } from '../scripts/pattern.js'
import { createClient } from '../src/database/client.js'
import { MediaWorker } from '../src/modules/media/worker.js'
import { disk, incoming, MiB } from '../src/modules/media/storage.js'
import { run } from '../src/modules/media/ffmpeg.js'
import { range } from '../src/modules/media/playback.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const base = '/api/v1'
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const admin = randomUUID(), viewer = randomUUID(), movie = randomUUID(), episode = randomUUID()
const season = randomUUID(), second = randomUUID()
const featureMovie = randomUUID(), feature = randomUUID(), technical = randomUUID()
const password = randomUUID()
let app: INestApplication
let api: ReturnType<typeof request>
let worker: MediaWorker
let refreshCookie: string
let bearer: string, user: string, clip: Buffer, vtt: Buffer, image: Buffer
let checked = false
const upload = (kind: string, data: Buffer, filename: string, contentType: string, target?: string) =>
  api.post(base + '/admin/media').query({ kind, episodeId: target }).set('Authorization', bearer)
    .attach('file', data, { filename, contentType })
const video = (target = episode) => upload('VIDEO', clip, 'demo.mp4', 'video/mp4', target)
const adminPost = (path: string) => api.post(base + '/admin/' + path).set('Authorization', bearer)
const play = (id = episode) => api.post(base + '/episodes/' + id + '/playback')
const url = '/media/playback/' + episode + '/'
const cookie = (res: request.Response) => String(res.headers['set-cookie'][0]).split(';')[0]
const file = (name: string, ticket: string) => api.get(url + name).set('Cookie', ticket)

before(async () => {
  const [row] = await db.$queryRaw<{db: string}[]>`SELECT DATABASE() AS db`
  assert.equal(row.db, 'moviex_test')
  checked = true
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  api = request(app.getHttpServer())
  worker = app.get(MediaWorker)
  const passwordHash = await bcrypt.hash(password, 10)
  async function login(id: string, role: 'USER' | 'ADMIN') {
    const email = id + '@example.invalid'
    await db.user.create({ data: { id, role, email, displayName: 'Media test', verifiedAt: new Date(), passwordHash } })
    const response = await api.post(base + '/auth/login').set('Origin', origin).send({ email, password }).expect(200)
    if (role === 'USER') refreshCookie = cookie(response)
    return 'Bearer ' + response.body.accessToken
  }
  bearer = await login(admin, 'ADMIN')
  user = await login(viewer, 'USER')
  await db.movie.create({ data: {
    id: featureMovie, title: featureMovie, slug: featureMovie, releaseYear: 2025, ageRating: 'P', language: 'vi', kind: 'MOVIE',
    synopsis: 'Fixture', seasons: { create: { id: technical, title: 'Phim lẻ', number: 0, episodes: {
      create: { id: feature, number: 0, title: 'Feature' },
    } } },
  } })
  await db.movie.create({ data: {
    id: movie, title: movie, slug: movie, releaseYear: 2025, ageRating: 'P', language: 'vi', kind: 'TV_SERIES',
    synopsis: 'Fixture', seasons: { create: { id: season, title: 'Mùa', number: 1, episodes: {
      create: [episode, second].map((id, i) => ({ id, number: i + 1, title: 'Tập' })),
    } } },
  } })
  const sample = await pattern(5)
  const track = await caption()
  const dir = await incoming()
  const png = join(dir, randomUUID() + '.png')
  await run('ffmpeg', ['-i', sample.path, '-frames:v', '1', png], dir)
  ;[clip, vtt, image] = await Promise.all([sample.path, track.path, png].map(path => readFile(path)))
  await Promise.all([sample.path, track.path, png].map(path => unlink(path)))
})

after(async () => {
  await app?.close()
  if (checked) {
    const ids = { in: [admin, viewer] }
    const episodes = { in: [episode, second, feature] }
    const assets = await db.mediaAsset.findMany({ where: { uploadedById: ids } })
    await db.$transaction(async tx => {
      await tx.movieViewEvent.deleteMany({ where: { episodeId: episodes } })
      await tx.watchHistory.deleteMany({ where: { episodeId: episodes } })
      await tx.userNotification.deleteMany({ where: { userId: ids } })
      await tx.notification.deleteMany({ where: { movieId: { in: [movie, featureMovie] } } })
      await tx.bookmark.deleteMany({ where: { userId: ids } })
      await tx.transcodeJob.deleteMany({ where: { episodeId: episodes } })
      await tx.videoSource.deleteMany({ where: { episodeId: episodes } })
      await tx.subtitle.deleteMany({ where: { episodeId: episodes } })
      await tx.episode.deleteMany({ where: { id: episodes } })
      await tx.season.deleteMany({ where: { id: { in: [season, technical] } } })
      await tx.movie.deleteMany({ where: { id: { in: [movie, featureMovie] } } })
      await tx.auditLog.deleteMany({ where: { actorId: ids } })
      await tx.refreshSession.deleteMany({ where: { userId: ids } })
      await tx.user.updateMany({ where: { id: ids }, data: { avatarId: null } })
      await tx.mediaAsset.deleteMany({ where: { uploadedById: ids } })
      await tx.user.deleteMany({ where: { id: ids } })
    })
    for (const asset of assets) if (!asset.deletedAt) await disk.remove(asset.storageKey)
  }
  await db.$disconnect()
})

test('strict range parsing and local path boundaries', async () => {
  assert.deepEqual(range('bytes=-3', 10), { start: 7, end: 9 })
  assert.deepEqual(range('bytes=2-', 10), { start: 2, end: 9 })
  for (const value of ['bytes=-0', 'bytes=9-1', 'bytes=0-1,2-3', 'bytes=10-', 'bytes=-']) assert.equal(range(value, 10), null)
  await assert.rejects(disk.file('../storage', 'video.mp4'))
  const key = await disk.allocate(false)
  const path = join(await disk.folder(key), 'link')
  await symlink(await incoming(), path, 'junction')
  try { await assert.rejects(disk.file(key, 'link')) }
  finally { await unlink(path); await disk.remove(key) }
})

test('multipart validation, owner avatar, artwork, private draft trailer and referenced delete', async () => {
  await api.post(base + '/admin/media').set('Authorization', user).expect(403)
  await upload('VIDEO', image, 'fake.mp4', 'video/mp4', episode).expect(400)
  await upload('VIDEO', clip, 'fake.png', 'video/mp4', episode).expect(400)
  await upload('POSTER', image, 'x.png', 'image/jpeg').expect(400)
  await upload('SUBTITLE', Buffer.from('WEBVTT\n\n00:00.000 --> 00:01.000\n<script>'), 'x.vtt', 'text/vtt').expect(400)
  await upload('SUBTITLE', Buffer.from('WEBVTT\n\n1'), 'incomplete.vtt', 'text/vtt').expect(400)
  await upload('SUBTITLE', Buffer.alloc(MiB + 100), 'big.vtt', 'text/vtt').expect(413)
  const avatar = base + '/users/me/avatar'
  const own = await api.post(avatar).set('Authorization', user).attach('file', image, 'test.png').expect(201)
  await api.get(avatar).set('Authorization', user).expect(200).expect('Content-Type', /image\/png/)
  await api.get(avatar).set('Authorization', bearer).expect(404)
  await api.delete(avatar + '/' + own.body.id).set('Authorization', bearer).expect(404)
  await api.delete(avatar + '/' + own.body.id).set('Authorization', user).expect(200)
  const poster = await upload('POSTER', image, 'image.png', 'image/png').expect(201)
  const trailer = await upload('TRAILER', clip, 'sample.mp4', 'video/mp4').expect(201)
  await api.patch(base + '/admin/movies/' + movie).set('Authorization', bearer)
    .send({ posterId: poster.body.id, trailerId: trailer.body.id }).expect(200)
  await api.delete(base + '/admin/media/' + poster.body.id).set('Authorization', bearer).expect(409)
  await api.get('/media/artwork/' + poster.body.id).expect(404)
  await api.get('/media/trailers/' + trailer.body.id).expect(404)
})

test('atomic claim, duplicate job, retry after FFmpeg failure, cancellation and recovery', async () => {
  const { job } = (await video(second).expect(201)).body
  assert.equal((await video(second).expect(201)).body.job.id, job.id)
  await adminPost('jobs/' + job.id + '/cancel').expect(200)
  assert.equal(await worker.once(job.id), false)
  await adminPost('jobs/' + job.id + '/retry').expect(200)
  const original = process.env.FFMPEG_PATH
  process.env.FFMPEG_PATH = join(await incoming(), 'missing-' + randomUUID())
  try {
    for (let i = 0; i < 3; i++) await worker.once(job.id)
  } finally {
    if (original) process.env.FFMPEG_PATH = original
    else delete process.env.FFMPEG_PATH
  }
  const failed = await api.get(base + '/admin/jobs/' + job.id).set('Authorization', bearer).expect(200)
  assert.equal(failed.body.state, 'FAILED')
  assert.equal(failed.body.errorCode, 'TRANSCODE_FAILED')
  await adminPost('episodes/' + second + '/publish').expect(409)
  await adminPost('jobs/' + job.id + '/retry').expect(200)
  await db.transcodeJob.update({ where: { id: job.id }, data: { state: 'PROCESSING', attempts: 3, updatedAt: new Date(0) } })
  assert.equal(await worker.once(job.id), false)
  const expired = await db.transcodeJob.findUniqueOrThrow({ where: { id: job.id }, include: { input: true } })
  assert.equal(expired.errorCode, 'LEASE_EXPIRED')
  assert.equal(expired.input.state, 'FAILED')
  await adminPost('jobs/' + job.id + '/retry').expect(200)
  await db.transcodeJob.update({ where: { id: job.id }, data: { state: 'PROCESSING', updatedAt: new Date(0) } })
  const attempts = await Promise.all([worker.once(job.id), worker.once(job.id)])
  assert.equal(attempts.filter(Boolean).length, 1)
  assert.equal((await db.transcodeJob.findUniqueOrThrow({ where: { id: job.id } })).state, 'READY')
})

test('branding assets, references and video policy', async () => {
  const configure = (data: object) => api.patch(base + '/admin/settings').set('Authorization', bearer).send(data)
  const keys = ['LOGO', 'FAVICON', 'VIDEO'] as const
  const previous = await db.systemSetting.findMany({ where: { key: { in: [...keys] } } })
  try {
    for (const kind of ['LOGO', 'FAVICON']) {
      const { id } = (await upload(kind, image, 'brand.png', 'image/png').expect(201)).body
      const path = '/media/artwork/' + id
      await api.get(path).expect(404)
      await configure({ [kind]: id }).expect(200)
      await api.get(path).expect(200)
      await api.delete(base + '/admin/media/' + id).set('Authorization', bearer).expect(409)
      await configure({ [kind]: null }).expect(200)
      await api.get(path).expect(404)
    }
    await configure({ VIDEO: { maxDurationSeconds: 1, maxUploadMiB: 512, autoplayNext: false } }).expect(200)
    await video(feature).expect(400)
  } finally {
    await db.$transaction(async tx => {
      await tx.systemSetting.deleteMany({ where: { key: { in: [...keys] } } })
      for (const row of previous) if (row.value !== null) await tx.systemSetting.create({ data: { ...row, value: row.value } })
    })
  }
})

test('feature publication, source metadata and scoped viewer credentials', async () => {
  await adminPost('movies/' + featureMovie + '/publish').expect(200)
  await adminPost('episodes/' + feature + '/publish').expect(409)
  const { job } = (await video(feature).expect(201)).body
  await worker.once(job.id)
  await adminPost('episodes/' + feature + '/publish').expect(200)
  const detail = (await api.get(base + '/movies/' + featureMovie).expect(200)).body
  assert.equal(detail.feature.playable, true)
  assert.equal(detail.feature.id, feature)
  assert.deepEqual(detail.seasons, [])
  const info = await api.get(base + '/admin/episodes/' + feature + '/sources').set('Authorization', bearer).expect(200)
  assert.equal(info.body.jobs[0].probe.audio, 'aac')
  assert.equal(info.body.sources.length, 5)
  assert.ok(!info.text.includes('storageKey'))
  const metrics = await api.get(base + '/admin/media/metrics').set('Authorization', bearer).expect(200)
  assert.ok(metrics.body.readyEpisodes >= 2)
  const list = await api.get(base + '/admin/media').set('Authorization', bearer).expect(200)
  assert.ok(!list.text.includes('storageKey'))
  const ticket = cookie(await play(feature).set('Authorization', user).expect(200))
  const mp4 = '/media/playback/' + feature + '/video.mp4'
  await api.get(mp4).set('Cookie', ticket).set('Range', 'bytes=-20').expect(206).expect('Content-Length', '20')
  await api.get(mp4).set('Cookie', ticket + 'x').expect(401)
  const maintenance = (value: boolean) => api.patch(base + '/admin/settings').set('Authorization', bearer)
    .send({ MAINTENANCE: value }).expect(200)
  try {
    await maintenance(true)
    await api.get(mp4).set('Cookie', ticket).expect(503)
    await play(feature).set('Authorization', user).expect(503)
    await play(feature).set('Authorization', bearer).expect(200)
  } finally {
    await maintenance(false)
  }
  await adminPost('episodes/' + feature + '/unpublish').expect(200)
  await api.get(mp4).set('Cookie', ticket).expect(404)
})

test('published playback, protected files, view deduplication and session revocation', async () => {
  const { job } = (await video().expect(201)).body
  assert.equal(job.probe.codec, 'h264')
  await adminPost('episodes/' + episode + '/publish').expect(409)
  await worker.once(job.id)
  const status = await api.get(base + '/admin/jobs/' + job.id).set('Authorization', bearer).expect(200)
  assert.equal(status.body.progress, 100)
  assert.ok(!status.text.includes('storageKey'))
  const sub = (await upload('SUBTITLE', vtt, 'track.vtt', 'text/vtt').expect(201)).body
  const track = await api.put(base + '/admin/episodes/' + episode + '/subtitles').set('Authorization', bearer)
    .send({ assetId: sub.id, language: 'vi', label: 'Tiếng Việt' }).expect(200)
  await play().expect(401)
  await play().set('Authorization', user).expect(404)
  await play().query({ preview: true }).set('Authorization', user).expect(403)
  const preview = await play().query({ preview: true }).set('Authorization', bearer).expect(200)
  await file('master.m3u8', cookie(preview)).expect(200)
  await adminPost('episodes/' + episode + '/publish').expect(200)
  await adminPost('seasons/' + season + '/publish').expect(200)
  await adminPost('movies/' + movie + '/publish').expect(200)
  const detail = (await api.get(base + '/movies/' + movie).expect(200)).body
  assert.equal(detail.playable, true)
  await api.get('/media/artwork/' + detail.posterId).expect(200)
  await api.get('/media/trailers/' + detail.trailerId).set('Range', 'bytes=0-7').expect(206)
  const response = await play().set('Authorization', user).expect(200)
  assert.match(String(response.headers['set-cookie']), /HttpOnly.*SameSite=Strict/)
  assert.ok(!/storageKey|private\/|moviex_play/.test(response.text))
  const ticket = cookie(response)
  const names = ['video.mp4', 'master.m3u8', '360.m3u8', '360-00000.ts', track.body.id + '.vtt']
  const demo = base + '/episodes/' + episode + '/demo-playback'
  const grant = () => api.post(demo).set('Origin', origin)
  const root = '/media/demo/' + episode + '/'
  const source = await db.videoSource.findFirstOrThrow({
    where: { episodeId: episode, type: 'MP4' }, include: { asset: true },
  })
  const rights = {
    episodeId: episode, assetId: source.assetId, checksum: source.asset.checksum, license: 'test-pattern',
    expires: new Date(Date.now() + 60000).toISOString(), subtitles: [{ id: track.body.id, assetId: sub.id }],
  }
  const previous = process.env.DEMO_RIGHTS_JSON
  try {
    process.env.DEMO_RIGHTS_JSON = '[]'
    await grant().expect(403)
    process.env.DEMO_RIGHTS_JSON = JSON.stringify([rights])
    await api.post(demo).expect(403)
    await grant().query({ preview: true }).expect(400)
    const issued = await grant().expect(200)
    const key = cookie(issued)
    assert.match(String(issued.headers['set-cookie']), /HttpOnly.*SameSite=Strict/)
    assert.doesNotMatch(issued.text, /moviex_demo|storageKey|checksum|private\//)
    for (const name of names) {
      await api.get(root + name).expect(401)
      await api.head(root + name).set('Cookie', key).expect(200)
      await api.get(root + name).set('Cookie', key).expect(200)
    }
    await api.get(root + names[0]).set('Cookie', key).set('Range', 'bytes=2-8').expect(206)
    await api.get(root + names[0]).set('Cookie', key).set('Range', 'bytes=999999999-').expect(416)
    await api.get(root + names[0]).set('Cookie', ticket).expect(401)
    await file(names[0], key).expect(401)
    await api.get('/media/demo/' + second + '/video.mp4').set('Cookie', key).expect(401)
    await api.get(root + 'input.mp4').set('Cookie', key).expect(404)
    process.env.DEMO_RIGHTS_JSON = JSON.stringify([{ ...rights, subtitles: [] }])
    await api.get(root + names[4]).set('Cookie', key).expect(404)
    for (const override of [{ checksum: '0'.repeat(64) }, { assetId: second }, { expires: new Date(0).toISOString() }]) {
      process.env.DEMO_RIGHTS_JSON = JSON.stringify([{ ...rights, ...override }])
      await grant().expect(403)
      await api.get(root + names[3]).set('Cookie', key).expect(403)
    }
    process.env.DEMO_RIGHTS_JSON = JSON.stringify([rights])
    await db.movie.update({ where: { id: movie }, data: { publishState: 'DRAFT' } })
    try {
      await grant().expect(404)
      await api.get(root + names[1]).set('Cookie', key).expect(404)
    } finally {
      await db.movie.update({ where: { id: movie }, data: { publishState: 'PUBLISHED' } })
    }
    process.env.DEMO_RIGHTS_JSON = '[]'
    for (const name of names) await api.get(root + name).set('Cookie', key).expect(403)
  } finally {
    if (previous === undefined) delete process.env.DEMO_RIGHTS_JSON
    else process.env.DEMO_RIGHTS_JSON = previous
  }
  for (const name of names) await api.get(url + name).expect(401)
  await api.get('/media/playback/' + second + '/video.mp4').set('Cookie', ticket).expect(401)
  await file('..%2Finput.mp4', ticket).expect(404)
  await file('input.mp4', ticket).expect(404)
  await file('fake.key', ticket).expect(404)
  const head = await api.head(url + names[0]).set('Cookie', ticket).expect(200)
  assert.ok(Number(head.headers['content-length']) > 1000)
  await file(names[0], ticket).set('Range', 'bytes=1-8').expect(206).expect('Content-Length', '8').expect('Content-Range', /^bytes 1-8\//)
  await file(names[0], ticket).set('Range', 'bytes=999999999-').expect(416).expect('Content-Range', /^bytes \*\//)
  const text = async (name: string) => {
    const reply = await file(name, ticket).buffer(true).parse((res, done) => {
      let data = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { data += chunk })
      res.on('end', () => done(null, { data }))
    }).expect(200)
    return String(reply.body.data)
  }
  const master = await text(names[1])
  assert.match(master, /^#EXTM3U/)
  const variants = master.split('\n').filter(line => line.endsWith('.m3u8'))
  assert.ok(variants.length >= 2)
  for (const variant of variants) {
    const playlist = await text(variant)
    assert.match(playlist, /#EXT-X-ENDLIST/)
    for (const segment of playlist.split('\n').filter(line => line.endsWith('.ts'))) {
      await file(segment, ticket).expect(200).expect('Content-Type', /video\/mp2t/)
    }
  }
  assert.match(await text(names[4]), /WEBVTT/)
  const missing = await file('360-99999.ts', ticket).expect(404)
  assert.equal(missing.body.code, 'HTTP_404')
  assert.ok(!missing.text.includes('storage'))
  const view = () => api.post(url + 'view').set('Origin', origin).set('Cookie', ticket)
  await view().expect(409)
  await wait(3100)
  assert.equal((await view().expect(200)).body.counted, true)
  const refreshed = await api.post(base + '/auth/refresh').set('Origin', origin).set('Cookie', refreshCookie).expect(200)
  user = 'Bearer ' + refreshed.body.accessToken
  await file('master.m3u8', ticket).expect(200)
  const renewed = cookie(await play().set('Authorization', user).expect(200))
  assert.ok(renewed !== ticket)
  await file('360-00000.ts', renewed).expect(200)
  assert.equal((await view().expect(200)).body.counted, false)
  const history = base + '/users/me/history'
  await api.put(history + '/' + episode).set('Authorization', user).send({ revision: 0, seconds: 1 }).expect(200)
  await api.delete(history).set('Authorization', user).expect(200)
  assert.equal(await db.movieViewEvent.count({ where: { episodeId: episode } }), 1)
  await adminPost('movies/' + movie + '/unpublish').expect(200)
  for (const name of names) await file(name, ticket).expect(404)
  await adminPost('movies/' + movie + '/publish').expect(200)
  await db.user.update({ where: { id: viewer }, data: { lockedAt: new Date() } })
  for (const name of names) await file(name, ticket).expect(401)
  await db.user.update({ where: { id: viewer }, data: { lockedAt: null } })
  await db.refreshSession.updateMany({ where: { userId: viewer }, data: { revokedAt: new Date() } })
  await file(names[0], ticket).expect(401)
})

test('progress revision, two devices, latest playable TV episode and release delivery', async () => {
  const email = viewer + '@example.invalid'
  async function login() {
    return 'Bearer ' + (await api.post(base + '/auth/login').set('Origin', origin).send({ email, password }).expect(200)).body.accessToken
  }
  const a = await login(), b = await login()
  const me = base + '/users/me'
  const history = me + '/history'
  const get = (path: string, auth = a) => api.get(path).set('Authorization', auth)
  const save = (auth: string, id: string, revision: number, seconds: number) =>
    api.put(history + '/' + id).set('Authorization', auth).send({ revision, seconds })
  const start = (await get(history + '/' + episode).expect(200)).body
  await save(a, episode, start.revision, -1).expect(400)
  await save(a, episode, start.revision, start.durationSeconds + 1).expect(400)
  await api.put(history + '/' + episode).set('Authorization', a)
    .send({ seconds: 1, durationSeconds: 1000, revision: start.revision }).expect(400)
  const race = await Promise.all([save(a, episode, start.revision, 1), save(b, episode, start.revision, 2)])
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409])
  const winner = race.find(r => r.status === 200)!.body
  const current = (await get(history + '/' + episode, b).expect(200)).body
  assert.equal(current.resumeSeconds, winner.seconds)
  assert.equal((await get(history, bearer).expect(200)).body.total, 0)
  await api.delete(history + '/' + episode).set('Authorization', bearer).expect(200)
  await save(b, episode, start.revision, 0).expect(409)
  await api.put(me + '/bookmarks/' + movie).set('Authorization', a).expect(200)
  await save(b, second, current.revision, 2).expect(404)
  await adminPost('episodes/' + second + '/publish').expect(200)
  await adminPost('episodes/' + second + '/publish').expect(200)
  assert.equal((await get(me + '/notifications/unread-count')).body.unread, 1)
  const next = (await save(b, second, current.revision, 2).expect(200)).body
  const ongoing = (await get(me + '/continue-watching').expect(200)).body
  assert.equal(ongoing.total, 1)
  assert.equal(ongoing.items[0].episodeId, second)
  assert.equal((await get(history + '?kind=TV_SERIES&sort=oldest&q=' + movie).expect(200)).body.items[0].episodeId, episode)
  const end = (await save(a, second, next.revision, next.durationSeconds).expect(200)).body
  assert.equal(end.completed, true)
  assert.equal(end.resumeSeconds, 0)
  assert.equal((await get(me + '/continue-watching')).body.total, 0)
  assert.equal((await get(history + '?status=completed')).body.total, 1)
  assert.equal((await get(history + '?movieId=' + movie).expect(200)).body.total, 2)
  assert.equal((await get(history + '?movieId=unrelated').expect(200)).body.total, 0)
  await get(history + '?movieId=bad%2Fid').expect(400)
  await save(a, second, end.revision, 0).expect(200)
  const one = (await api.delete(history + '/' + second).set('Authorization', b).expect(200)).body
  assert.equal(one.deleted, 1)
  await save(a, second, one.revision - 1, 1).expect(409)
  await api.delete(history).set('Authorization', a).expect(200)
  await save(b, episode, one.revision, 2).expect(409)
  assert.equal((await get(history, b)).body.total, 0)
})

const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
test('Chrome decodes native MP4 and HLS.js from the real server', { skip: !existsSync(chrome) }, async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  try {
    const page = await browser.newPage()
    const address = await app.getUrl()
    const session = await page.request.post(address + base + '/episodes/' + episode + '/playback', { headers: { Authorization: bearer } })
    assert.equal(session.status(), 200)
    await page.goto(address + '/api/docs')
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('hls.js/dist/hls.min.js') })
    for (const format of ['video.mp4', 'master.m3u8']) {
      const src = url + format
      await page.evaluate(`(async () => {
        const player = document.createElement('video')
        player.muted = true
        document.body.append(player)
        let hls
        if ("${format}" === "video.mp4") player.src = "${src}"
        else {
          hls = new Hls()
          hls.loadSource("${src}")
          hls.attachMedia(player)
        }
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Playback timeout')), 15000)
          player.ontimeupdate = () => {
            if (player.currentTime > 0.3 && player.videoWidth > 0) { clearTimeout(timer); resolve() }
          }
          player.play().catch(reject)
        })
        hls?.destroy()
        player.remove()
      })()`)
    }
  } finally { await browser.close() }
})
