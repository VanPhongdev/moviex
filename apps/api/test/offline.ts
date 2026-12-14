import { randomBytes, randomUUID } from 'node:crypto'

process.env.NODE_ENV = 'test'
for (const name of ['AUTH_ACCESS_SECRET', 'AUTH_REFRESH_SECRET', 'OUTBOX_SECRET']) {
  process.env[name] = randomBytes(48).toString('base64url')
}

// A closed loopback port keeps the HTTP suite independent of any configured DB.
process.env.TEST_DATABASE_URL = 'mysql://offline:' + randomUUID() + '@127.0.0.1:1/moviex_test'
