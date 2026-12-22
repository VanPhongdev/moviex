import 'reflect-metadata'
import 'dotenv/config'
import { ConfigService } from '@nestjs/config'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, open, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { PrismaService } from '../src/database/prisma.module.js'
import { CatalogStore, visible } from '../src/modules/catalog/store.js'
import { Assets } from '../src/modules/media/assets.js'
import { readySource } from '../src/modules/catalog/media.js'
import { demoEpisodes, localGrantFile, localGrants } from '../src/modules/media/demo.js'
import { disk, digest } from '../src/modules/media/storage.js'
import { run } from '../src/modules/media/ffmpeg.js'
import { MediaWorker } from '../src/modules/media/worker.js'
import { films, licenseUrl, sourcePage, type Film } from './open-films.js'

function credit(film: Film) {
  return film.title + ' — ' + film.credit + '. ' + licenseUrl(film) + ' · ' + sourcePage(film)
    + ' · MovieX: chuyển mã MP4/HLS.' + (film.number <= 1 ? ' Bìa được cắt từ khung hình trong phim.' : '')
}

async function download(film: Film, dir: string) {
  const response = await fetch('https://upload.wikimedia.org/wikipedia/commons/' + film.path, {
    redirect: 'error', signal: AbortSignal.timeout(1800000), headers: { 'User-Agent': 'MovieX-local-demo/1.0 (open movie installer)' },
  })
  if (!response.ok || !response.body) throw new Error('Wikimedia HTTP ' + response.status)
  const hash = createHash('sha1')
  const file = await open(join(dir, 'source'), 'wx')
  let bytes = 0
  try {
    for await (const chunk of response.body) {
      bytes += chunk.length
      if (bytes > film.size) throw new Error('Dung lượng vượt bản kê')
      hash.update(chunk)
      await file.writeFile(chunk)
    }
  } finally { await file.close() }
  if (bytes !== film.size || hash.digest('hex') !== film.sha1) throw new Error('Nguồn tải khác bản đã đối chiếu')
  console.log('Đã xác minh bản nguồn. Đang tạo MP4 đầu vào…')
  await run('ffmpeg', ['-nostdin', '-protocol_whitelist', 'file', '-i', 'source', '-map', '0:v:0', '-map', '0:a:0?',
    '-map_metadata', '-1', '-vf', 'scale=640:-2', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', 'film.mp4'], dir, undefined, 1800000)
}

async function install(prisma: PrismaService, film: Film) {
  const db = prisma.client
  const series = film.number > 0
  const slug = series ? 'caminandes' : film.slug
  const movieId = 'open-' + slug
  const seasonId = movieId + '-season'
  const episodeId = 'open-ep-' + film.slug
  const kind = series ? 'TV_SERIES' : 'MOVIE'
  const grants = localGrants()
  const previous = grants.find(row => row.episodeId === episodeId)
  if (previous) {
    const where = { ...readySource, episodeId, assetId: previous.assetId,
      asset: { ...readySource.asset, checksum: previous.checksum },
      episode: { ...visible, season: { ...visible, movie: { ...visible, slug } } } }
    const source = await db.videoSource.findFirst({ where: { ...where, type: 'MP4' }, include: { asset: true } })
    if (!source) throw new Error('Nguồn đã thay đổi. Kiểm tra trong CMS.')
    await db.videoSource.findFirstOrThrow({ where: { ...where, type: 'HLS_MASTER' } })
    await disk.file(source.asset.storageKey, 'master.m3u8')
    if (await digest(await disk.file(source.asset.storageKey, 'video.mp4')) !== previous.checksum) throw new Error('MP4 đã thay đổi')
    if (Date.parse(previous.expires) > Date.now()) return
  }

  const dir = await mkdtemp(join(dirname(localGrantFile), 'tmp-'))
  try {
    await download(film, dir)
    const path = join(dir, 'film.mp4')
    const checksum = await digest(path)
    const key = episodeId + ':' + checksum
    if (await db.transcodeJob.count({ where: { episodeId, NOT: { idempotencyKey: key } } })) {
      throw new Error('Tập đã có video khác. Kiểm tra trong CMS.')
    }
    await db.$transaction(async tx => {
      await tx.movie.upsert({ where: { id: movieId }, update: {}, create: {
        id: movieId, slug, title: series ? 'Caminandes' : film.title, kind,
        synopsis: (series ? films.filter(f => f.number > 0) : [film]).map(credit).join('\n'),
        releaseYear: series ? 2013 : film.year, ageRating: 'NR', language: series ? 'zxx' : 'en', releaseStatus: 'COMPLETED',
      } })
      await tx.season.upsert({ where: { id: seasonId }, update: {}, create: {
        id: seasonId, kind, movieId, number: series ? 1 : 0, title: series ? 'Mùa 1' : 'Phim lẻ',
      } })
      await tx.episode.upsert({ where: { id: episodeId }, update: {}, create: {
        id: episodeId, seasonId, kind, number: film.number, title: film.title, synopsis: credit(film),
      } })
    })
    const result = await new Assets(new CatalogStore(prisma)).upload({ id: null }, 'VIDEO',
      { path, originalname: 'film.mp4', mimetype: 'video/mp4', size: (await stat(path)).size }, episodeId)
    if (!result.job) throw new Error('Thiếu job')
    console.log('Đang xử lý MP4 và các mức chất lượng HLS…')
    await new MediaWorker(prisma).once(result.job.id)
    const job = await db.transcodeJob.findUniqueOrThrow({ where: { id: result.job.id } })
    if (job.state !== 'READY') throw new Error('Chuyển mã: ' + job.state)
    const source = await db.videoSource.findFirstOrThrow({ where: { episodeId, type: 'MP4', state: 'READY' }, include: { asset: true } })
    const published = { publishState: 'PUBLISHED' as const, publishedAt: new Date() }
    await db.$transaction([
      db.movie.update({ where: { id: movieId, slug, deletedAt: null }, data: published }),
      db.season.update({ where: { id: seasonId, movieId, deletedAt: null }, data: published }),
      db.episode.update({ where: { id: episodeId, seasonId, deletedAt: null }, data: published }),
    ])
    const entries = grants.filter(row => row.episodeId !== episodeId)
    if (!source.asset.checksum) throw new Error('Thiếu checksum đầu ra')
    entries.push({ episodeId, assetId: source.assetId, checksum: source.asset.checksum, license: licenseUrl(film),
      expires: '2099-01-01T00:00:00.000Z', subtitles: [] })
    const tmp = join(dir, randomUUID())
    await writeFile(tmp, JSON.stringify(entries), { flag: 'wx' })
    await rename(tmp, localGrantFile)
  } finally { await rm(dir, { recursive: true, force: true }) }
}

async function main() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw new Error('Chỉ dùng trên moviex_dev local')
  const prisma = new PrismaService(new ConfigService())
  try {
    await prisma.checkReadiness()
    const root = dirname(localGrantFile)
    await mkdir(root, { recursive: true })
    await run('ffmpeg', ['-version'], root)
    await run('ffprobe', ['-version'], root)
    const lock = join(root, 'setup.lock')
    const handle = await open(lock, 'wx')
    try {
      for (const film of films) {
        console.log('Đang kiểm tra/cài:', film.title)
        try {
          await install(prisma, film)
        } catch (error) {
          throw new Error(film.title + ': ' + (error instanceof Error ? error.message : 'Cài đặt thất bại'))
        }
        console.log('Đã kiểm tra:', film.title)
      }
      const movieIds = films.map(film => 'open-' + (film.number ? 'caminandes' : film.slug))
      const playable = await demoEpisodes(prisma.client, movieIds)
      if (!films.every(film => playable.some(row => row.id === 'open-ep-' + film.slug))) {
        throw new Error('Quyền Guest chưa đủ cho cả bảy tập. Kiểm tra DEMO_RIGHTS_JSON và danh mục.')
      }
      for (const film of films.filter(film => film.number <= 1)) {
        await addPoster(prisma, film)
      }
      console.log('Cả bảy video đã sẵn sàng cho khách. Chạy npm run dev để xem.')
    } finally { await handle.close(); await rm(lock) }
  } finally { await prisma.onModuleDestroy() }
}

async function addPoster(prisma: PrismaService, film: Film) {
  const db = prisma.client
  const movieId = 'open-' + (film.number ? 'caminandes' : film.slug)
  const movie = await db.movie.findUniqueOrThrow({ where: { id: movieId } })
  if (movie.posterId) return
  const episodeId = 'open-ep-' + film.slug
  const grant = localGrants().find(rule => rule.episodeId === episodeId)
  if (!grant) throw new Error('Thiếu quyền dùng bản phim làm ảnh')
  const asset = await db.mediaAsset.findFirstOrThrow({ where: { id: grant.assetId, checksum: grant.checksum } })
  const path = await disk.file(asset.storageKey, 'video.mp4')
  const dir = await mkdtemp(join(dirname(localGrantFile), 'poster-'))
  try {
    await run('ffmpeg', ['-nostdin', '-protocol_whitelist', 'file', '-ss', '40', '-i', path,
      '-frames:v', '1', '-vf', 'scale=-2:480,crop=320:480', 'poster.png'], dir)
    const image = join(dir, 'poster.png')
    const poster = await new Assets(new CatalogStore(prisma)).upload({ id: null }, 'POSTER',
      { path: image, originalname: 'poster.png', mimetype: 'image/png', size: (await stat(image)).size })
    await db.movie.update({ where: { id: movieId, posterId: null }, data: { posterId: poster.id } })
  } finally { await rm(dir, { recursive: true, force: true }) }
}

void main().catch((error: Error) => {
  console.error('demo:setup:', error.message.replace(/mysql:\/\/\S+/gi, '[MySQL]'))
  process.exitCode = 1
})
