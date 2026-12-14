import { available } from '../../common/settings.js'
import { createParamDecorator, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import { AuthGuard, PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import type { Request } from 'express'
import { PrismaService } from '../../database/prisma.module.js'
import type { Role } from '../../generated/prisma/client.js'

export const issuer = 'moviex-api'
export const audience = 'moviex-web'
export const lifetime = 600
export const Viewing = () => SetMetadata('viewing', true)
export const Public = () => SetMetadata('public', true)
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles)
export const CookieOrigin = () => SetMetadata('cookieOrigin', true)

export interface Principal {
  id: string
  role: Role
  familyId: string
}

export const Current = createParamDecorator((_data: unknown, ctx: ExecutionContext): Principal =>
  ctx.switchToHttp().getRequest().user)

@Injectable()
export class AccessStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, private readonly db: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow<string>('AUTH_ACCESS_SECRET'),
      algorithms: ['HS256'], issuer, audience, ignoreExpiration: false,
    })
  }

  async validate(payload: { sub: string, sid: string, role: Role, exp: number }): Promise<Principal> {
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string' || !Number.isInteger(payload.exp)) {
      throw new UnauthorizedException()
    }
    const session = await this.db.client.refreshSession.findFirst({
      where: {
        id: payload.sid, userId: payload.sub, revokedAt: null, rotatedAt: null, expiresAt: { gt: new Date() },
        user: { state: 'ACTIVE', verifiedAt: { not: null }, deletedAt: null, lockedAt: null },
      },
      select: { familyId: true, user: { select: { id: true, role: true } } },
    })
    if (!session || session.user.role !== payload.role) throw new UnauthorizedException()
    return { ...session.user, familyId: session.familyId }
  }
}

@Injectable()
export class AccessGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector, private readonly config: ConfigService, private readonly db: PrismaService) {
    super()
  }

  async canActivate(ctx: ExecutionContext) {
    const handlers = [ctx.getHandler(), ctx.getClass()]
    const req = ctx.switchToHttp().getRequest<Request & { user: Principal }>()
    if (this.reflector.getAllAndOverride('cookieOrigin', handlers) &&
        req.headers.origin !== this.config.getOrThrow('WEB_ORIGIN')) throw new ForbiddenException()
    if (this.reflector.getAllAndOverride('viewing', handlers)) await available(this.db.client)
    if (this.reflector.getAllAndOverride('public', handlers)) return true
    await super.canActivate(ctx)
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', handlers)
    if (roles && !roles.includes(req.user.role)) throw new ForbiddenException()
    return true
  }
}
