import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../database/prisma.module.js'
import { Prisma } from '../../generated/prisma/client.js'
import type { Page } from './catalog.dto.js'
import type { Principal } from '../auth/policy.js'

export type Tx = Prisma.TransactionClient
export const visible = { deletedAt: null, publishState: 'PUBLISHED' } as const
export const paging = ({ page, limit }: Page) => ({ skip: (page - 1) * limit, take: limit })
export function pageOf<T>(items: T[], total: number, { page, limit }: Page) {
  return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
}
export function required<T>(item: T | null): T {
  if (item === null) throw new NotFoundException()
  return item
}
export function checkPatch(input: object) {
  if (!Object.values(input).some(value => value !== undefined)) throw new BadRequestException()
}
export function date(value?: string | null) {
  if (value == null) return value
  const result = new Date(value)
  if (!Number.isFinite(result.getTime()) || result.getUTCFullYear() < 1000 ||
      result.toISOString().slice(0, 10) !== value.slice(0, 10)) throw new BadRequestException()
  return result
}

@Injectable()
export class CatalogStore {
  constructor(private readonly prisma: PrismaService) {}
  get db() { return this.prisma.client }

  async write<T extends { id: string }>(actor: Principal | { id: null }, targetType: string, action: string,
    run: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.db.$transaction(async tx => {
        const result = await run(tx)
        await tx.auditLog.create({ data: {
          actorId: actor.id, targetId: result.id, targetType, action: (actor.id ? 'catalog.' : 'sample.') + action,
        } })
        return result
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (['P2002', 'P2034'].includes(error.code)) throw new ConflictException()
        if (['P2000', 'P2003', 'P2011', 'P2020'].includes(error.code)) throw new BadRequestException()
        if (error.code === 'P2025') throw new NotFoundException()
      }
      throw error
    }
  }
}
