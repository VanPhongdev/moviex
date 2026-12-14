import { audit } from '../../common/audit.js'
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

  modify<T extends { id: string }>(actor: Principal, targetType: string, action: string, id: string,
    run: (tx: Tx) => Promise<T>) {
    return this.write(actor, targetType, action, run, id)
  }

  async write<T extends { id: string }>(actor: Principal | { id: null }, targetType: string, action: string,
    run: (tx: Tx) => Promise<T>, id?: string): Promise<T> {
    try {
      return await this.db.$transaction(async tx => {
        const before = id ? await status(tx, targetType, id) : null
        const result = await run(tx)
        const after = await status(tx, targetType, result.id)
        await audit(tx, actor.id, (actor.id ? 'catalog.' : 'sample.') + action,
          targetType, result.id, before, after ?? { deleted: true })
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

async function status(tx: Tx, type: string, id: string) {
  const where = { id }
  const select = { deletedAt: true, publishState: true }
  const basic = { where, select: { deletedAt: true } }
  switch (type) {
    case 'Movie': return tx.movie.findUnique({ where, select })
    case 'Season': return tx.season.findUnique({ where, select })
    case 'Episode': return tx.episode.findUnique({ where, select })
    case 'Banner': return tx.banner.findUnique({ where, select: { enabled: true, deletedAt: true } })
    case 'Genre': return tx.genre.findUnique(basic)
    case 'Person': return tx.person.findUnique(basic)
    case 'Country': return tx.country.findUnique(basic)
    case 'MediaAsset': return tx.mediaAsset.findUnique({ where, select: { state: true, deletedAt: true } })
    case 'TranscodeJob': return tx.transcodeJob.findUnique({ where, select: { state: true, attempts: true } })
    case 'Subtitle': return { deleted: !await tx.subtitle.count({ where }) }
    default: return {}
  }
}
