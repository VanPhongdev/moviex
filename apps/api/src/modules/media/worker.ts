import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../../database/prisma.module.js'
import { digest, disk } from './storage.js'
import { transcode } from './ffmpeg.js'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

export const statusFields = {
  id: true, episodeId: true, inputId: true, state: true, progress: true, probe: true,
  attempts: true, errorCode: true, startedAt: true, finishedAt: true,
} as const

@Injectable()
export class MediaWorker implements OnModuleInit, OnModuleDestroy {
  private interval?: NodeJS.Timeout
  private running?: Promise<unknown>
  private controller?: AbortController
  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return
    this.interval = setInterval(() => {
      if (!this.running) this.running = this.once()
        .catch(() => Logger.warn('Không truy cập được hàng đợi media', 'Media'))
        .finally(() => { this.running = undefined })
    }, 2000)
  }

  async onModuleDestroy() {
    clearInterval(this.interval)
    this.controller?.abort()
    await this.running
  }

  async once(id?: string) {
    const db = this.prisma.client
    const stale = { id, state: 'PROCESSING' as const, updatedAt: { lt: new Date(Date.now() - 120000) } }
    const expired = await db.transcodeJob.findMany({
      where: stale, take: 10, select: { id: true, inputId: true, attempts: true, startedAt: true },
    })
    for (const item of expired) {
      const failed = item.attempts >= 3
      const state = failed ? 'FAILED' : 'PENDING'
      await db.$transaction(async tx => {
        const recovered = await tx.transcodeJob.updateMany({
          where: { ...stale, id: item.id, startedAt: item.startedAt },
          data: { state, progress: 0, errorCode: 'LEASE_EXPIRED', finishedAt: failed ? new Date() : null },
        })
        if (recovered.count) await tx.mediaAsset.update({ where: { id: item.inputId }, data: { state } })
      })
    }
    const job = await db.transcodeJob.findFirst({
      where: { id, state: 'PENDING' }, orderBy: { createdAt: 'asc' }, include: { input: true },
    })
    if (!job) return false
    const startedAt = new Date()
    const claimed = await db.$transaction(async tx => {
      const result = await tx.transcodeJob.updateMany({
        where: { id: job.id, state: 'PENDING', attempts: job.attempts },
        data: { state: 'PROCESSING', attempts: { increment: 1 }, startedAt, progress: 1, errorCode: null },
      })
      if (result.count) await tx.mediaAsset.update({ where: { id: job.inputId }, data: { state: 'PROCESSING' } })
      return result
    })
    if (!claimed.count) return false
    const where = { id: job.id, state: 'PROCESSING' as const, attempts: job.attempts + 1, startedAt }
    const controller = this.controller = new AbortController()
    const progress = async (progress?: number) => {
      const result = await db.transcodeJob.updateMany({ where, data: { progress, updatedAt: new Date() } })
      if (!result.count) controller.abort()
    }
    const beat = setInterval(() => void progress().catch(() => controller.abort()), 3000)
    let key: string | undefined
    try {
      const path = await disk.file(job.input.storageKey, 'input.mp4')
      const output = key = await disk.allocate(false)
      const dir = await disk.folder(output)
      const { variants, info } = await transcode(path, dir, controller.signal, progress)
      const checksum = await digest(join(dir, 'video.mp4'))
      let sizeBytes = 0n
      for (const file of await readdir(dir)) sizeBytes += BigInt((await stat(join(dir, file))).size)
      await db.$transaction(async tx => {
        await tx.transcodeJob.update({ where, data: { state: 'READY', progress: 100, finishedAt: new Date() } })
        const episode = await tx.episode.update({
          where: { id: job.episodeId, deletedAt: null, season: { deletedAt: null, movie: { deletedAt: null } } },
          data: { durationSeconds: Math.ceil(info.duration) }, include: { season: true },
        })
        if (episode.kind === 'MOVIE') await tx.movie.update({
          where: { id: episode.season.movieId }, data: { durationSeconds: episode.durationSeconds },
        })
        const asset = await tx.mediaAsset.create({ data: {
          kind: 'VIDEO', checksum, storageKey: output, sizeBytes, mime: 'video/mp4', state: 'READY',
          uploadedById: job.input.uploadedById,
        } })
        const base = { episodeId: episode.id, assetId: asset.id, state: 'READY' as const }
        await tx.videoSource.deleteMany({ where: { episodeId: episode.id } })
        await tx.videoSource.createMany({ data: [
          { ...base, type: 'MP4', variant: 'original', height: info.height },
          { ...base, type: 'HLS_MASTER', variant: 'auto' },
          ...variants.map(v => ({ ...base, ...v, type: 'HLS_VARIANT' as const, variant: v.height + 'p' })),
        ] })
        await tx.mediaAsset.update({ where: { id: job.inputId }, data: { state: 'READY' } })
      })
    } catch {
      if (key) await disk.remove(key).catch(() => Logger.warn('Cần dọn output lỗi', 'Media'))
      const failed = where.attempts >= 3
      const state = failed ? 'FAILED' : 'PENDING'
      await db.$transaction(async tx => {
        const result = await tx.transcodeJob.updateMany({ where, data: {
          state, errorCode: 'TRANSCODE_FAILED', finishedAt: failed ? new Date() : null,
        } })
        if (result.count) await tx.mediaAsset.update({ where: { id: job.inputId }, data: { state } })
      })
    } finally { clearInterval(beat) }
    return true
  }
}
