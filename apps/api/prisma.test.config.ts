import { config } from 'dotenv'
import { defineConfig } from 'prisma/config'
import { databaseUrl } from './src/config/database.js'

config({ path: '.env.test', quiet: true })
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: databaseUrl(process.env.TEST_DATABASE_URL, 'test').href },
})
