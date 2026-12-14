import { readSettings } from '../../common/settings.js'
import { BadRequestException, ConflictException, Injectable, PayloadTooLargeException } from '@nestjs/common'
import { lstat, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { CatalogStore, required } from '../catalog/store.js'
import type { Principal } from '../auth/policy.js'
import { digest, disk, limits, MiB, signature, type Kind, type Upload } from './storage.js'
import { mp4, probe, run } from './ffmpeg.js'
import { statusFields } from './worker.js'

export function vtt(bytes: Buffer) {
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trim()
  const [header, ...cues] = text.split(/\n{2,}/)
  if (header !== 'WEBVTT' || !cues.length || /[\p{Cc}\uFFFD]/u.test(text.replaceAll('\n', ''))) throw new BadRequestException()
  const time = (s: string) => s.split(':').reduce((total, n) => total * 60 + Number(n), 0)
  let previous = 0
  for (const cue of cues) {
    const lines = cue.split('\n')
    if (/^\d+$/.test(lines[0])) lines.shift()
    const timing = lines.shift()
    if (!timing) throw new BadRequestException()
    const range = timing.split(' --> ')
    if (range.length !== 2 || !range.every(t => /^(?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}$/.test(t)) ||
        time(range[0]) < previous || time(range[0]) >= time(range[1]) ||
        !lines.length || lines.some(line => !line.trim() || /[<>&]/.test(line))) throw new BadRequestException()
    previous = time(range[0])
  }
  return text + '\n'
}

async function validate(file: Upload, kind: Kind, dir: string) {
  const ext = extname(file.originalname).toLowerCase()
  const mime = file.mimetype
  const input = await lstat(file.path)
  if (!file.size || /[\\/:]|\.\./.test(file.originalname) || !input.isFile() || input.nlink !== 1) throw new BadRequestException()
  if (file.size > limits[kind] * MiB) throw new PayloadTooLargeException()
  const head = await signature(file.path)
  if (kind === 'VIDEO' || kind === 'TRAILER') {
    if (mime !== 'video/mp4' || ext !== '.mp4' || head.toString('ascii', 4, 8) !== 'ftyp') throw new BadRequestException()
    const info = await probe(file.path, dir)
    if (kind === 'TRAILER') {
      if (info.duration > 600) throw new BadRequestException()
      await mp4(file.path, dir)
    } else await rename(file.path, join(dir, 'input.mp4'))
    return { mime, info, name: kind === 'VIDEO' ? 'input.mp4' : 'video.mp4' }
  }
  if (kind === 'SUBTITLE') {
    if (mime !== 'text/vtt' || ext !== '.vtt') throw new BadRequestException()
    await writeFile(join(dir, 'track.vtt'), vtt(await readFile(file.path)), { flag: 'wx' })
    return { mime, name: 'track.vtt' }
  }
  const png = ext === '.png' && mime === 'image/png' && head.toString('hex', 0, 8) === '89504e470d0a1a0a'
  const jpg = ['.jpg', '.jpeg'].includes(ext) && mime === 'image/jpeg' && head.toString('hex', 0, 3) === 'ffd8ff'
  if (!png && !jpg) throw new BadRequestException()
  const max = kind === 'AVATAR' ? 1024 : 4096
  await run('ffmpeg', ['-nostdin', '-protocol_whitelist', 'file', '-f', png ? 'png_pipe' : 'jpeg_pipe',
    '-max_pixels', String(max * max), '-i', file.path, '-frames:v', '1', '-map_metadata', '-1', 'image.png'], dir)
  return { mime: 'image/png', name: 'image.png' }
}

@Injectable()
export class Assets {
  constructor(private readonly store: CatalogStore) {}

  async upload(actor: Principal | { id: null }, kind: Kind, file: Upload, episodeId?: string) {
    if (!file) throw new BadRequestException()
    let key: string | undefined
    try {
      if (!Object.hasOwn(limits, kind) || (kind === 'VIDEO' ? !episodeId : episodeId !== undefined)) throw new BadRequestException()
      const policy = kind === 'VIDEO' ? (await readSettings(this.store.db)).VIDEO : undefined
      if (policy && file.size > policy.maxUploadMiB * MiB) throw new PayloadTooLargeException()
      const isPublic = !['VIDEO', 'SUBTITLE', 'AVATAR'].includes(kind)
      const storageKey = key = await disk.allocate(isPublic)
      const dir = await disk.folder(storageKey)
      const { name, mime, info } = await validate(file, kind, dir)
      if (policy && info && info.duration > policy.maxDurationSeconds) throw new BadRequestException()
      const path = join(dir, name)
      const sizeBytes = (await lstat(path)).size
      if (!sizeBytes || sizeBytes > limits[kind] * MiB) throw new PayloadTooLargeException()
      const checksum = await digest(path)
      const result = await this.store.write(actor, 'MediaAsset', 'upload', async tx => {
        if (episodeId) {
          required(await tx.episode.findFirst({ where: {
            id: episodeId, deletedAt: null, season: { deletedAt: null, movie: { deletedAt: null } },
          } }))
          const existing = await tx.transcodeJob.findUnique({
            where: { idempotencyKey: episodeId + ':' + checksum }, select: statusFields,
          })
          if (existing) return { id: existing.inputId, job: existing }
          if (await tx.transcodeJob.count({ where: { episodeId, state: { in: ['PROCESSING', 'PENDING'] } } })) throw new ConflictException()
        }
        const asset = await tx.mediaAsset.create({ data: {
          storageKey, checksum, mime, sizeBytes, kind, isPublic, uploadedById: actor.id, state: episodeId ? 'PENDING' : 'READY',
        } })
        if (kind === 'AVATAR' && actor.id) await tx.user.update({ where: { id: actor.id }, data: { avatarId: asset.id } })
        const job = episodeId ? await tx.transcodeJob.create({ data: {
          episodeId, inputId: asset.id, probe: info, idempotencyKey: episodeId + ':' + checksum,
        }, select: statusFields }) : undefined
        return { id: asset.id, kind, state: asset.state, job }
      })
      if (!('kind' in result)) await disk.remove(storageKey)
      return result
    } catch (e) {
      if (key) await disk.remove(key)
      throw e
    } finally { await unlink(file.path).catch(() => undefined) }
  }

  async remove(actor: Principal, id: string) {
    const asset = await this.store.modify(actor, 'MediaAsset', 'delete', id, async tx => {
      const row = required(await tx.mediaAsset.findFirst({
        where: { id, ...(actor.role === 'ADMIN' ? {} : { uploadedById: actor.id, kind: 'AVATAR' }) },
        include: { _count: true },
      }))
      if ((row.kind === 'LOGO' || row.kind === 'FAVICON') &&
        (await tx.systemSetting.findUnique({ where: { key: row.kind } }))?.value === row.id) throw new ConflictException()
      if (row.kind === 'AVATAR' && row.uploadedById !== actor.id) throw new ConflictException()
      if (Object.values(row._count).some(Boolean) || row.storageKey.startsWith('preset/')) throw new ConflictException()
      return tx.mediaAsset.update({ where: { id }, data: { deletedAt: new Date() } })
    })
    await disk.remove(asset.storageKey)
    return { id }
  }
}
