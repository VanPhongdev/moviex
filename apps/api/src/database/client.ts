import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import { PrismaClient } from '../generated/prisma/client.js'
import { databaseUrl, type DatabaseMode } from '../config/database.js'

export function createClient(value: string | undefined, mode: Exclude<DatabaseMode, 'shadow'>) {
  const url = databaseUrl(value, mode)
  const adapter = new PrismaMariaDb({
    host: url.hostname, port: Number(url.port || 3306), database: url.pathname.slice(1),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    allowPublicKeyRetrieval: true, timezone: 'Z', connectionLimit: 5,
    connectTimeout: 1500, acquireTimeout: 2500, socketTimeout: 10000,
  })
  return new PrismaClient({ adapter, errorFormat: 'minimal' })
}
