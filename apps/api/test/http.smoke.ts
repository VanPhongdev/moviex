import './offline.js'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { ModulesContainer, MetadataScanner, Reflector } from '@nestjs/core'
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js'
import { RequestMethod } from '@nestjs/common'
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

test('all controller routes retain their access policy and cookie origin checks', () => {
  const scanner = new MetadataScanner()
  const reflector = new Reflector()
  let routes = 0
  let admin = 0
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (!metatype) continue
      const proto = metatype.prototype
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = proto[name]
        const method = Reflect.getMetadata(METHOD_METADATA, handler)
        if (method === undefined) continue
        const path: string = [metatype, handler].map(t => Reflect.getMetadata(PATH_METADATA, t))
          .join('/').replace(/\/+/g, '/').replace(/^\/|\/$/g, '')
        const policy = (key: string): unknown => reflector.getAllAndOverride(key, [handler, metatype])
        const read = method === RequestMethod.GET || method === RequestMethod.HEAD
        const publicRead = /^(health|settings\/public|genres|countries|people|banners|seasons|movies|media)(\/|$)/.test(path)
          && !path.endsWith('/rating')
        const openPost = /^(auth\/(register|login|verify-email|resend-verification|forgot-password|reset-password|bootstrap|refresh|logout)|media\/playback\/:id\/view)$/.test(path)
        const guestGrant = method === RequestMethod.POST && path === 'episodes/:id/demo-playback'
        assert.equal(!!policy('public'), read ? publicRead : openPost || guestGrant, path)
        if (guestGrant) assert.ok(policy('cookieOrigin'), path)
        if (path.startsWith('admin/') || path === 'test/admin') {
          assert.deepEqual(policy('roles'), ['ADMIN'], path)
          admin++
        }
        if (/^auth\/(login|refresh|bootstrap|logout|logout-all|change-password)$/.test(path)
          || path.endsWith('/view')) assert.ok(policy('cookieOrigin'), path)
        routes++
      }
    }
  }
  assert.ok(routes > 100 && admin > 50)
  console.log('Controller routes:', routes, 'Admin including probe:', admin)
})

test('invalid configuration fails early', () => {
  assert.throws(() => validateEnv({ PORT: 65536 }))
  assert.throws(() => validateEnv({ WEB_ORIGIN: '*' }))
})
