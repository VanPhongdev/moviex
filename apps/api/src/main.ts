import { ConfigService } from '@nestjs/config'
import { createApp } from './app.js'

async function bootstrap() {
  const app = await createApp()
  app.enableShutdownHooks()
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'), '127.0.0.1')
}

bootstrap().catch(() => {
  console.error('Không thể khởi động MovieX API. Kiểm tra cấu hình và cổng.')
  process.exitCode = 1
})
