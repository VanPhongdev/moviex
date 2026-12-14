import 'reflect-metadata'
import 'dotenv/config'
import { ConfigService } from '@nestjs/config'
import { setTimeout as wait } from 'node:timers/promises'
import { PrismaService } from '../src/database/prisma.module.js'
import { CatalogStore, required, visible } from '../src/modules/catalog/store.js'
import { Assets } from '../src/modules/media/assets.js'
import { MediaWorker } from '../src/modules/media/worker.js'
import { caption, pattern } from './pattern.js'
import { disk } from '../src/modules/media/storage.js'

if (process.env.NODE_ENV === 'test') throw new Error('Chỉ dành cho moviex_dev')
const prisma = new PrismaService(new ConfigService())
const db = prisma.client
const store = new CatalogStore(prisma)
const assets = new Assets(store)
const worker = new MediaWorker(prisma)
const system = { id: null }
async function attach(index: number) {
  const movieId = 'demo-movie-' + index
  const episodeId = movieId + '-episode-' + index
  const episode = required(await db.episode.findFirst({ where: {
    id: episodeId, deletedAt: null, season: { movieId, deletedAt: null, movie: { ...visible, slug: movieId } },
  }, include: { jobs: { include: { input: true } }, sources: { include: { asset: true } }, subtitles: { include: { asset: true } } } }))
  if (episode.jobs.some(j => j.input.uploadedById) || (episode.sources.length && !episode.jobs.length)) {
    throw new Error('Đã có nội dung tùy chỉnh')
  }
  const label = 'MovieX demo'
  const existing = episode.subtitles.find(s => s.label === label && s.language === 'vi')
  if (episode.jobs[0]?.state === 'READY' && existing) {
    const source = required(episode.sources.find(s => s.type === 'MP4' && s.state === 'READY') ?? null)
    await disk.file(source.asset.storageKey, 'video.mp4')
    await disk.file(source.asset.storageKey, 'master.m3u8')
    await disk.file(existing.asset.storageKey, 'track.vtt')
    console.log(episodeId, episode.jobs[0].id, 'READY', episode.publishState)
    return
  }
  let jobId = episode.jobs[0]?.id
  if (!jobId) {
    const result = await assets.upload(system, 'VIDEO', await pattern(), episodeId)
    jobId = required(result.job ?? null).id
  }
  for (let i = 0; i < 120; i++) {
    const job = await db.transcodeJob.findUniqueOrThrow({ where: { id: jobId } })
    if (job.state === 'READY') break
    if (job.state === 'PENDING') await worker.once(jobId)
    else if (job.state === 'PROCESSING') await wait(1000)
    else throw new Error('Cần retry job')
  }
  required(await db.transcodeJob.findFirst({ where: { id: jobId, state: 'READY' } }))
  const assetId = existing?.assetId ?? (await assets.upload(system, 'SUBTITLE', await caption())).id
  await store.write(system, 'Episode', 'publish', async tx => {
    required(await tx.transcodeJob.findFirst({ where: { id: jobId, state: 'READY' } }))
    required(await tx.videoSource.findFirst({ where: { episodeId, state: 'READY', type: 'MP4', deletedAt: null } }))
    if (!existing) await tx.subtitle.create({ data: { assetId, episodeId, language: 'vi', label, state: 'READY' } })
    const data = { publishState: 'PUBLISHED' as const, publishedAt: new Date() }
    await tx.season.updateMany({ where: { id: episode.seasonId, publishState: 'DRAFT', deletedAt: null }, data })
    return tx.episode.update({ where: { id: episodeId, deletedAt: null }, data: {
      ...data, publishedAt: episode.publishedAt ?? data.publishedAt,
    } })
  })
  console.log(episodeId, jobId, 'READY')
}

try {
  await attach(0)
  await attach(1)
} catch {
  console.error('Không thể tạo mẫu. Kiểm tra seed, FFmpeg, quyền ghi, nội dung tùy chỉnh và trạng thái job.')
  process.exitCode = 1
} finally { await db.$disconnect() }
