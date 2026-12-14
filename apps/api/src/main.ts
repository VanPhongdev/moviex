import { ConfigService } from '@nestjs/config'
import { createApp } from './app.js'

async function bootstrap() {
  const app = await createApp()
  app.enableShutdownHooks()
  try {
    await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '127.0.0.1')
  } catch (error) {
    await app.close()
    throw error
  }
}

bootstrap().catch(() => {
  console.error('Không thể khởi động MovieX API. Kiểm tra cấu hình và cổng.')
  process.exitCode = 1
})
