import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { config } from 'dotenv'
import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import request from 'supertest'
import { createClient } from '../src/database/client.js'
import { DevOutbox, type Letter } from '../src/modules/auth/outbox.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const mail: Letter[] = []
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const email = randomUUID() + '@example.invalid'
const password = randomUUID()
const credentials = { email, password }
const profile = { ...credentials, displayName: 'Phim Việt' }
const me = '/api/v1/users/me'
const admin = '/api/v1/test/admin'
let app: INestApplication
let api: ReturnType<typeof request>
let userId: string
const post = (path: string) => api.post('/api/v1/auth/' + path).set('Origin', origin)
const get = (jwt: string, path = me) => api.get(path).auth(jwt, { type: 'bearer' })
const refresh = (cookie: string) => post('refresh').set('Cookie', cookie)
const latest = () => new URL(mail.at(-1)!.link).hash.slice(7)

function session(response: request.Response) {
  const header = response.headers['set-cookie']?.[0] ?? ''
  assert.ok(header.includes('HttpOnly') && header.includes('Path=/api/v1/auth') && header.includes('SameSite=Strict'))
  assert.deepEqual(Object.keys(response.body).sort(), ['accessToken', 'expiresIn'])
  return { jwt: response.body.accessToken as string, cookie: header.split(';')[0] }
}

async function login(pass = password) {
  return session(await post('login').send({ email, password: pass }).expect(200))
}

before(async () => {
  const [row] = await db.$queryRaw<{name: string}[]>`SELECT DATABASE() AS name`
  assert.equal(row.name, 'moviex_test')
  const { createApp } = await import('../src/app.js')
  app = await createApp()
  app.get(DevOutbox).deliver = async message => { mail.push(message) }
  api = request(app.getHttpServer())
})

after(async () => {
  await app?.close()
  if (userId) {
    await db.$transaction(async tx => {
      const where = { userId }
      await tx.notificationPreference.deleteMany({ where })
      await tx.refreshSession.deleteMany({ where })
      await tx.emailVerificationToken.deleteMany({ where })
      await tx.passwordResetToken.deleteMany({ where })
      await tx.user.deleteMany({ where: { id: userId, email } })
    })
  }
  await db.$disconnect()
})

test('register race, normalization, verification cooldown, expiry and one-time claim', async () => {
  await api.get(me).expect(401)
  await api.get(admin).expect(401)
  await post('register').send({ ...profile, role: 'ADMIN' }).expect(400)
  await post('register').send({ ...profile, password: 'ề'.repeat(25) }).expect(400)
  const pair = await Promise.all([
    post('register').send(profile),
    post('register').send({ ...profile, email: ' ' + email.toUpperCase() + ' ' }),
  ])
  assert.deepEqual(pair.map(r => r.status).sort(), [202, 409])
  const user = await db.user.findUniqueOrThrow({ where: { email } })
  userId = user.id
  assert.ok(user.passwordHash.startsWith('$2') && !user.verifiedAt && user.role === 'USER')
  await post('login').send(credentials).expect(401)
  await post('resend-verification').send({ email }).expect(202)
  assert.equal(mail.length, 1)
  assert.ok(mail[0].link.startsWith(origin + '/verify-email#token='))
  const token = latest()
  const stored = await db.emailVerificationToken.findFirstOrThrow({ where: { userId } })
  assert.ok(stored.tokenHash !== token)
  await db.emailVerificationToken.update({ where: { id: stored.id }, data: {
    expiresAt: new Date(0), createdAt: new Date(0),
  } })
  await post('verify-email').send({ token }).expect(400)
  await post('resend-verification').send({ email }).expect(202)
  assert.equal(mail.length, 2)
  const attempts = await Promise.all([1, 2].map(() => post('verify-email').send({ token: latest() })))
  assert.deepEqual(attempts.map(r => r.status).sort(), [204, 400])
  await post('login').send({ email, password: randomUUID() }).expect(401)
})

test('access signature, expiry, role changes, profile whitelist and session ownership', async () => {
  await api.post('/api/v1/auth/login').send(credentials).expect(403)
  const { jwt } = await login()
  await get(jwt, admin).expect(403)
  const claims = app.get(JwtService).decode(jwt)
  const expired = app.get(JwtService).sign({ sub: userId, role: 'USER', sid: claims.sid }, { expiresIn: -10 })
  await get(expired).expect(401)
  for (const options of [{ issuer: 'other' }, { audience: 'other' }, { algorithm: 'HS384' as const }]) {
    const invalid = app.get(JwtService).sign({ sub: userId, role: 'USER', sid: claims.sid }, options)
    await get(invalid).expect(401)
  }
  await get(jwt + 'x').expect(401)
  const result = await get(jwt).expect(200)
  assert.equal(result.body.email, email)
  assert.ok(!result.text.includes('Hash'))
  const auth = 'Bearer ' + jwt
  for (const extra of [{ role: 'ADMIN' }, { email }, { state: 'ACTIVE' }]) {
    await api.patch(me).set('Authorization', auth).send({ displayName: 'A', ...extra }).expect(400)
  }
  await api.patch(me).set('Authorization', auth).send({ displayName: 'An' }).expect(200)
  await api.put(me + '/avatar').set('Authorization', auth).send({ avatar: '../file' }).expect(400)
  await api.put(me + '/avatar').set('Authorization', auth).send({ avatar: 'moon' }).expect(200)
  await api.patch(me + '/preferences').set('Authorization', auth).send({ replies: false }).expect(200)
  const updated = (await get(jwt).expect(200)).body
  assert.ok(updated.displayName === 'An' && updated.preferences.replies === false && updated.avatar.startsWith('data:image/'))
  const list = (await get(jwt, me + '/sessions').expect(200)).body
  assert.ok(list[0].current && !JSON.stringify(list).includes('tokenHash'))
  await db.user.update({ where: { id: userId }, data: { role: 'ADMIN' } })
  await get(jwt).expect(401)
  const elevated = await login()
  await get(elevated.jwt, admin).expect(204)
  await db.user.update({ where: { id: userId }, data: { role: 'USER' } })
  await get(elevated.jwt, admin).expect(401)
  const other = await db.user.create({ data: {
    email: randomUUID() + '@example.invalid', passwordHash: (await db.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash,
    displayName: 'Other', verifiedAt: new Date(),
  } })
  const familyId = randomUUID()
  try {
    await db.refreshSession.create({ data: {
      familyId, userId: other.id, expiresAt: new Date(Date.now() + 60000),
      tokenHash: randomUUID().replaceAll('-', '').repeat(2),
    } })
    await api.delete(me + '/sessions/' + familyId).set('Authorization', auth).expect(404)
    await api.delete(me + '/sessions/' + list[0].id).set('Authorization', auth).expect(204)
    await get(jwt).expect(401)
  } finally {
    await db.refreshSession.deleteMany({ where: { userId: other.id } })
    await db.user.delete({ where: { id: other.id } })
  }
})

test('Origin, rotation, replay revocation and concurrent refresh', async () => {
  await post('refresh').expect(401)
  const first = await login()
  await post('logout').set('Cookie', first.cookie).set('Origin', 'null').expect(403)
  await api.post('/api/v1/auth/refresh').set('Cookie', first.cookie).expect(403)
  await refresh(first.cookie).set('Origin', 'https://example.org').expect(403)
  const second = session(await refresh(first.cookie).expect(200))
  assert.ok(first.cookie !== second.cookie)
  await get(first.jwt).expect(401)
  await get(second.jwt).expect(200)
  await refresh(first.cookie).expect(401)
  await get(second.jwt).expect(401)
  await refresh(second.cookie).expect(401)
  const concurrent = await login()
  const responses = await Promise.all([refresh(concurrent.cookie), refresh(concurrent.cookie)])
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 401])
  const winner = session(responses.find(r => r.status === 200)!)
  await get(winner.jwt).expect(401)
  await refresh(winner.cookie).expect(401)
  const old = await login()
  await db.refreshSession.update({ where: { id: app.get(JwtService).decode(old.jwt).sid }, data: { expiresAt: new Date(0) } })
  await refresh(old.cookie).expect(401)
  await get(old.jwt).expect(401)
})

test('lock, logout current and logout all', async () => {
  const a = await login()
  const b = await login()
  await db.user.update({ where: { id: userId }, data: { state: 'LOCKED' } })
  await get(a.jwt).expect(401)
  await refresh(a.cookie).expect(401)
  await db.user.update({ where: { id: userId }, data: { state: 'ACTIVE' } })
  const out = await post('logout').set('Cookie', a.cookie).expect(204)
  assert.ok(out.headers['set-cookie'][0].includes('Path=/api/v1/auth'))
  await refresh(a.cookie).expect(401)
  await get(a.jwt).expect(401)
  await get(b.jwt).expect(200)
  await post('logout-all').auth(b.jwt, { type: 'bearer' }).expect(204)
  await refresh(b.cookie).expect(401)
  await get(b.jwt).expect(401)
})

test('forgot response, one-time reset, password change and session invalidation', async () => {
  const a = await login()
  const absent = await post('forgot-password').send({ email: 'absent-' + email }).expect(202)
  const present = await post('forgot-password').send({ email }).expect(202)
  assert.deepEqual(absent.body, present.body)
  const count = mail.length
  await post('forgot-password').send({ email }).expect(202)
  assert.equal(mail.length, count)
  assert.ok(mail.at(-1)!.link.startsWith(origin + '/reset-password#token='))
  await db.passwordResetToken.updateMany({ where: { userId }, data: { expiresAt: new Date(0), createdAt: new Date(0) } })
  await post('reset-password').send({ token: latest(), newPassword: randomUUID() }).expect(400)
  await post('forgot-password').send({ email }).expect(202)
  const input = { token: latest(), newPassword: randomUUID() }
  await post('reset-password').send(input).expect(204)
  await post('reset-password').send(input).expect(400)
  await get(a.jwt).expect(401)
  await refresh(a.cookie).expect(401)
  await post('login').send(credentials).expect(401)
  const b = await login(input.newPassword)
  const change = (currentPassword: string) => post('change-password')
    .auth(b.jwt, { type: 'bearer' }).send({ currentPassword, newPassword: randomUUID() })
  await change(password).expect(401)
  await change(input.newPassword).expect(204)
  await get(b.jwt).expect(401)
  await refresh(b.cookie).expect(401)
})

test('throttle invalid verification requests', async () => {
  let status = 0
  for (let n = 0; n < 13; n++) status = (await post('verify-email').send({})).status
  assert.equal(status, 429)
})
