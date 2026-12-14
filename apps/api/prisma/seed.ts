import 'dotenv/config'
import { createClient } from '../src/database/client.js'
import { seed } from './catalog.js'

const db = createClient(process.env.DATABASE_URL, 'dev')
try {
  await seed(db, process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD)
  console.log('Đã kiểm tra và bổ sung dữ liệu mẫu MovieX.')
} catch {
  console.error('Seed thất bại. Kiểm tra migration, email, mật khẩu Admin và xung đột dữ liệu.')
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
