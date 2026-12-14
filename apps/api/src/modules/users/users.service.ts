import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../database/prisma.module.js'
import { AuthService } from '../auth/auth.service.js'
import type { Principal } from '../auth/policy.js'
import { avatars, type Avatar, type PreferencesDto } from './users.dto.js'

const defaults = { releases: true, replies: true, broadcasts: true }
const shapes = {
  sun: '<circle cx="32" cy="32" r="20" fill="#ffb544"/>',
  moon: '<path d="M38 8a24 24 0 1 0 18 34A24 24 0 0 1 38 8" fill="#b7d2ff"/>',
  star: '<path d="M32 5L39 25L60 32L39 39L32 59L25 39L4 32L25 25Z" fill="#ff4852"/>',
}

function preset(name: Avatar) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">' +
    '<rect width="64" height="64" fill="#18181b"/>' + shapes[name] + '</svg>'
  return Buffer.from(svg)
}

@Injectable()
export class UsersService {
  constructor(private readonly db: PrismaService, private readonly auth: AuthService) {}

  async profile(id: string) {
    const user = await this.db.client.user.findUniqueOrThrow({
      where: { id },
      select: {
        id: true, displayName: true, role: true, email: true, verifiedAt: true,
        avatar: { select: { storageKey: true } },
        preferences: { select: { releases: true, replies: true, broadcasts: true } },
      },
    })
    const name = avatars.find(key => 'preset/' + key === user.avatar?.storageKey)
    return {
      ...user, preferences: user.preferences ?? defaults,
      avatar: name ? 'data:image/svg+xml;base64,' + preset(name).toString('base64') : user.avatar ? '/api/v1/users/me/avatar' : null,
    }
  }

  async rename(id: string, displayName: string) {
    await this.db.client.user.update({ where: { id }, data: { displayName } })
    return this.profile(id)
  }

  async avatar(id: string, name: Avatar) {
    const storageKey = 'preset/' + name
    const mime = 'image/svg+xml'
    const sizeBytes = BigInt(preset(name).length)
    if (sizeBytes > 1024n) throw new BadRequestException()
    await this.db.client.user.update({
      where: { id },
      data: { avatar: { connectOrCreate: {
        where: { storageKey }, create: { storageKey, mime, sizeBytes, kind: 'AVATAR', state: 'READY' },
      } } },
    })
    return this.profile(id)
  }

  async preferences(userId: string, patch: PreferencesDto) {
    if (Object.values(patch).every(value => value === undefined)) throw new BadRequestException()
    return this.db.client.notificationPreference.upsert({
      where: { userId }, create: { userId, ...patch }, update: { ...patch },
      select: { releases: true, replies: true, broadcasts: true },
    })
  }

  async sessions(user: Principal) {
    const rows = await this.db.client.refreshSession.findMany({
      where: { userId: user.id, rotatedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { familyId: true, createdAt: true, lastUsedAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map(({ familyId, ...row }) => ({ ...row, id: familyId, current: familyId === user.familyId }))
  }

  async revoke(userId: string, id: string) {
    const result = await this.auth.revoke(userId, id)
    if (!result.count) throw new NotFoundException()
  }
}
