import { Module, ValidationPipe } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { ErrorFilter, requestContext } from './common/http.js'
import { validateEnv } from './config/env.js'
import { HealthModule } from './modules/health/health.module.js'

@Module({
  imports: [ConfigModule.forRoot({
    isGlobal: true, validate: validateEnv,
    envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
  }), HealthModule],
})
class AppModule {}

export async function createApp() {
  const app = await NestFactory.create(AppModule, { abortOnError: false })
  app.use(requestContext)
  app.setGlobalPrefix('api/v1')
  app.enableCors({
    origin: [app.get(ConfigService).getOrThrow<string>('WEB_ORIGIN')],
    credentials: true, exposedHeaders: ['X-Request-Id'],
  })
  app.useGlobalPipes(new ValidationPipe({
    transform: true, whitelist: true, forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }))
  app.useGlobalFilters(new ErrorFilter())
  const config = new DocumentBuilder().setTitle('MovieX local').setVersion('1').build()
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config))
  await app.init()
  // Nest 12 chỉ gắn bộ xử lý 404 dưới global prefix.
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      code: 'HTTP_404', message: 'Không tìm thấy tài nguyên',
      requestId: res.getHeader('X-Request-Id'),
    })
  })
  return app
}
