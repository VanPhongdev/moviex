import { ConfigService } from '@nestjs/config'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readdir, readFile, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runtimeEnv } from '../src/config/env.js'
import { validPassword } from '../src/modules/auth/auth.dto.js'
import { DevOutbox, readLetter } from '../src/modules/auth/outbox.js'

test('bcrypt password length is bounded in characters and UTF-8 bytes', () => {
  expect(validPassword('à'.repeat(36))).toBe(true)
  expect(validPassword('à'.repeat(37))).toBe(false)
  expect(validPassword('a'.repeat(11))).toBe(false)
  expect(validPassword(' '.repeat(20))).toBe(false)
  expect(validPassword('a'.repeat(20) + '\0')).toBe(false)
  expect(validPassword(null)).toBe(false)
})

test('runtime refuses absent, shared or short keys', () => {
  const key = randomBytes(48).toString('base64url')
  expect(() => runtimeEnv({})).toThrow()
  expect(() => runtimeEnv({ AUTH_ACCESS_SECRET: key, AUTH_REFRESH_SECRET: key, OUTBOX_SECRET: key })).toThrow()
  expect(() => runtimeEnv({ AUTH_ACCESS_SECRET: 'short' })).toThrow()
})

test('outbox encrypts each local letter and rejects tampering', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moviex-outbox-'))
  class TestOutbox extends DevOutbox {
    protected directory() { return dir }
  }
  const secret = randomBytes(48).toString('base64url')
  const origin = 'http://localhost:5173'
  const box = new TestOutbox(new ConfigService({ WEB_ORIGIN: origin, OUTBOX_SECRET: secret }))
  const address = 'test@example.invalid'
  const token = randomBytes(32).toString('base64url')
  try {
    await box.send(address, 'verify-email', token)
    const names = await readdir(dir)
    expect(names).toHaveLength(1)
    const data = await readFile(join(dir, names[0]))
    expect(data.includes(token) || data.includes(address)).toBe(false)
    const message = readLetter(data, secret)
    expect(message.to === address && message.link === origin + '/verify-email#token=' + token).toBe(true)
    data[29] ^= 1
    expect(() => readLetter(data, secret)).toThrow()
  } finally {
    for (const name of await readdir(dir)) await unlink(join(dir, name))
    await rmdir(dir)
  }
})
