import { AdminModule } from './modules/admin/admin.module.js'
import { Controller, Get, HttpCode, Module, ValidationPipe } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { ErrorFilter, requestContext } from './common/http.js'
import { runtimeEnv } from './config/env.js'
import { AuthModule } from './modules/auth/auth.module.js'
import { Roles } from './modules/auth/policy.js'
import { UsersModule } from './modules/users/users.module.js'
import { CatalogModule } from './modules/catalog/catalog.module.js'
import { MediaModule } from './modules/media/media.module.js'
import { ActivityModule } from './modules/activity/activity.module.js'
import { HealthModule } from './modules/health/health.module.js'

@Controller('test/admin')
class AdminProbe {
  @Get() @Roles('ADMIN') @HttpCode(204)
  check() {}
}

@Module({
  controllers: process.env.NODE_ENV === 'test' ? [AdminProbe] : [],
  imports: [ConfigModule.forRoot({
    isGlobal: true, validate: runtimeEnv,
    envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
  }), HealthModule, AuthModule, UsersModule, CatalogModule, MediaModule, ActivityModule, AdminModule],
})
class AppModule {}

export async function createApp() {
  const app = await NestFactory.create(AppModule, { abortOnError: false })
  app.use(requestContext)
  app.setGlobalPrefix('api/v1', { exclude: ['media/*path'] })
  app.enableCors({
    origin: [app.get(ConfigService).getOrThrow<string>('WEB_ORIGIN')],
    credentials: true, exposedHeaders: ['X-Request-Id'],
  })
  app.useGlobalPipes(new ValidationPipe({
    transform: true, whitelist: true, forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }))
  app.useGlobalFilters(new ErrorFilter())
  const config = new DocumentBuilder().setTitle('MovieX local').setVersion('1')
    .addCookieAuth('moviex_demo', { type: 'apiKey', in: 'cookie' }, 'demo')
    .addCookieAuth('moviex_play', { type: 'apiKey', in: 'cookie' }, 'playback')
    .addBearerAuth().addCookieAuth('moviex_refresh', { type: 'apiKey', in: 'cookie' }, 'refresh').build()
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
