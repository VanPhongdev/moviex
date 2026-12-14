import { databaseUrl } from '../src/config/database.js'
import { validateEnv } from '../src/config/env.js'

test.each([
  ['DATABASE_URL', 'dev'],
  ['TEST_DATABASE_URL', 'test'],
] as const)('Nest validation preserves %s from the env file', (key, mode) => {
  const url = 'mysql://tester:fixture@127.0.0.1:3306/moviex_' + mode
  const config = validateEnv({ [key]: url })
  expect(databaseUrl(config[key], mode).href).toBe(url)
  expect(config[mode === 'dev' ? 'TEST_DATABASE_URL' : 'DATABASE_URL']).toBeUndefined()
})

test.each([
  undefined, 'moviex_dev', 'moviex_shadow', 'moviex_test?database=moviex_dev',
  'moviex_test/../moviex_dev', 'moviex_test#other', 'moviex_test%00',
])('test guard rejects %s', name => {
  expect(() => databaseUrl(name && 'mysql://tester:fixture@localhost:3306/' + name, 'test')).toThrow()
})

test('no remote host, no root, no cross-mode fallback', () => {
  expect(() => databaseUrl('mysql://a:b@example.org/moviex_test', 'test')).toThrow()
  expect(() => databaseUrl('mysql://root:b@localhost/moviex_test', 'test')).toThrow()
  expect(() => databaseUrl('mysql://a:b@localhost/moviex_test', 'dev')).toThrow()
  expect(databaseUrl('mysql://a:b@127.0.0.1/moviex_test', 'test').pathname).toBe('/moviex_test')
})
