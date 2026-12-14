import { databaseUrl } from '../src/config/database.js'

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
