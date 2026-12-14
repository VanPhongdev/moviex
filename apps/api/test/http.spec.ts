import request from 'supertest'
import { createApp } from '../src/app.js'
import { validateEnv } from '../src/config/env.js'

let app: Awaited<ReturnType<typeof createApp>>
test('readiness returns a safe 503 while MySQL is offline', async () => {
  const result = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503)
  expect(result.body).toEqual({
    code: 'HTTP_503', message: 'Lỗi máy chủ', requestId: result.headers['x-request-id'],
  })
}, 15000)
beforeAll(async () => {
  app = await createApp()
}, 15000)
afterAll(async () => app.close())

test('basic health, request ID and CORS', async () => {
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
  await request(app.getHttpServer()).get('/api/v1/health').set('Origin', origin)
    .expect('Access-Control-Allow-Origin', origin)
    .expect('X-Request-Id', /^[a-f0-9-]{36}$/).expect(200, { status: 'ok' })
})

test.each(['/missing', '/api/v1/missing'])('safe 404 and CORS on %s', async path => {
  const res = await request(app.getHttpServer()).get(path + '?key=test-marker')
    .set('Origin', 'https://example.org').expect(404)
  expect(res.headers['access-control-allow-origin']).toBeUndefined()
  expect(res.body).toEqual({
    code: 'HTTP_404', message: 'Không tìm thấy tài nguyên',
    requestId: res.headers['x-request-id'],
  })
  expect(res.text).not.toContain('test-marker')
})

test('Swagger exposes health', async () => {
  const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200)
  expect(res.body.paths['/api/v1/health'].get.responses['200']).toBeDefined()
})

test('invalid configuration fails early', () => {
  expect(() => validateEnv({ PORT: 65536 })).toThrow()
  expect(() => validateEnv({ WEB_ORIGIN: '*' })).toThrow()
})
