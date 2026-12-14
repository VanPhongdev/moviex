import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '../../generated/prisma/client.js'
import { PrismaService } from '../../database/prisma.module.js'
import { visible, required, type Tx } from '../catalog/store.js'

export async function published(tx: Tx, id: string) {
  return required(await tx.movie.findFirst({ where: { id, ...visible }, select: { id: true, title: true } }))
}

@Injectable()
export class ActivityStore {
  constructor(private readonly prisma: PrismaService) {}
  get db() { return this.prisma.client }

  read<T>(fn: (tx: Tx) => Promise<T>) {
    return this.db.$transaction(fn, { isolationLevel: 'RepeatableRead' })
  }

  // Serialize mutations by the authenticated owner, including checks for an existing open report.
  async write<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM User WHERE id=${userId} FOR UPDATE`
          return fn(tx)
        }, { isolationLevel: 'Serializable' })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === 'P2034' && attempt < 2) continue
          if (['P2034', 'P2002'].includes(error.code)) throw new ConflictException()
          if (error.code === 'P2025') throw new NotFoundException()
        }
        throw error
      }
    }
  }
}
