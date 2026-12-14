import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { ThrottlerModule } from '@nestjs/throttler'
import { PrismaModule } from '../../database/prisma.module.js'
import { AuthController } from './auth.controller.js'
import { AuthService } from './auth.service.js'
import { DevOutbox } from './outbox.js'
import { AccessGuard, AccessStrategy, audience, issuer, lifetime } from './policy.js'

@Module({
  imports: [
    PrismaModule, PassportModule, ThrottlerModule.forRoot([{ ttl: 60000, limit: 12 }]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('AUTH_ACCESS_SECRET'),
        signOptions: { algorithm: 'HS256' as const, issuer, audience, expiresIn: lifetime },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, DevOutbox, AccessStrategy, { provide: APP_GUARD, useClass: AccessGuard }],
  exports: [AuthService],
})
export class AuthModule {}
