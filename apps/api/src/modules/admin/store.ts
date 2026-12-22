import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { PrismaService } from '../../database/prisma.module.js'
import { Prisma } from '../../generated/prisma/client.js'
import type { Principal } from '../auth/policy.js'
import type { Tx } from '../catalog/store.js'

export const active = { state: 'ACTIVE', lockedAt: null, verifiedAt: { not: null }, deletedAt: null } as const
export const newest = [{ createdAt: 'desc' as const }, { id: 'desc' as const }]

@Injectable()
export class AdminStore {
  constructor(private readonly prisma: PrismaService) {}
  get db() { return this.prisma.client }

  async write<T>(actor: Principal | null, run: (tx: Tx) => Promise<T>, lockAdmins = false): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(async tx => {
          if (lockAdmins) {
            await tx.$queryRaw`SELECT id FROM User WHERE role='ADMIN' AND state='ACTIVE'
              AND lockedAt IS NULL AND verifiedAt IS NOT NULL AND deletedAt IS NULL ORDER BY id FOR UPDATE`
          }
          if (actor && !await tx.refreshSession.count({ where: {
            familyId: actor.familyId, userId: actor.id, revokedAt: null, rotatedAt: null,
            expiresAt: { gt: new Date() }, user: { ...active, role: 'ADMIN' },
          } })) throw new UnauthorizedException()
          return run(tx)
        }, { isolationLevel: 'Serializable', timeout: 15000 })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          // A deadlock from SELECT ... FOR UPDATE is wrapped as a raw-query error.
          const adapter = error.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined
          const deadlock = lockAdmins && error.code === 'P2010' &&
            [error.meta?.code, adapter?.cause?.originalCode].some(code => String(code) === '1213')
          if ((deadlock || error.code === 'P2034') && attempt < 3) continue
          if (['P2034', 'P2002'].includes(error.code)) throw new ConflictException()
          if (error.code === 'P2025') throw new NotFoundException()
        }
        throw error
      }
    }
  }
}
