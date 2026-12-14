import { randomUUID } from 'node:crypto'

// A closed loopback port keeps the HTTP suite independent of any configured DB.
process.env.TEST_DATABASE_URL = 'mysql://offline:' + randomUUID() + '@127.0.0.1:1/moviex_test'
