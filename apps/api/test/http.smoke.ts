import './offline.js'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { validateEnv } from '../src/config/env.js'

let app: Awaited<ReturnType<typeof createApp>>
test('readiness returns a safe 503 while MySQL is offline', async () => {
  const result = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503)
  assert.deepEqual(result.body, {
    code: 'HTTP_503', message: 'Lỗi máy chủ', requestId: result.headers['x-request-id'],
  })
})
before(async () => {
  app = await createApp()
})
after(async () => app.close())

test('basic health, request ID and CORS', async () => {
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
  await request(app.getHttpServer()).get('/api/v1/health').set('Origin', origin)
    .expect('Access-Control-Allow-Origin', origin)
    .expect('X-Request-Id', /^[a-f0-9-]{36}$/).expect(200, { status: 'ok' })
})

for (const path of ['/missing', '/api/v1/missing']) test('safe 404 and CORS on ' + path, async () => {
  const res = await request(app.getHttpServer()).get(path + '?key=test-marker')
    .set('Origin', 'https://example.org').expect(404)
  assert.equal(res.headers['access-control-allow-origin'], undefined)
  assert.deepEqual(res.body, {
    code: 'HTTP_404', message: 'Không tìm thấy tài nguyên',
    requestId: res.headers['x-request-id'],
  })
  assert.ok(!res.text.includes('test-marker'))
})

test('Swagger documents health, login, cookie and bearer requirements', async () => {
  const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200)
  const { paths, components } = res.body
  assert.ok(paths['/api/v1/health'].get.responses['200'])
  assert.ok(paths['/api/v1/auth/login'].post.requestBody)
  assert.ok(paths['/api/v1/auth/refresh'].post.security[0].refresh)
  assert.ok(paths['/api/v1/users/me'].get.security[0].bearer)
  assert.ok(components.schemas.RegisterDto.properties.displayName)
  assert.equal(components.securitySchemes.refresh.name, 'moviex_refresh')
})

test('invalid configuration fails early', () => {
  assert.throws(() => validateEnv({ PORT: 65536 }))
  assert.throws(() => validateEnv({ WEB_ORIGIN: '*' }))
})
