import 'dotenv/config'
import { defineConfig } from 'prisma/config'
import { databaseUrl } from './src/config/database.js'

const url = process.env.DATABASE_URL
const shadow = process.env.SHADOW_DATABASE_URL

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: url ? {
    url: databaseUrl(url, 'dev').href,
    shadowDatabaseUrl: shadow ? databaseUrl(shadow, 'shadow').href : undefined,
  } : undefined,
})
