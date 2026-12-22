import { demoRights } from './demo.js'
import { available } from '../../common/settings.js'
import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { randomBytes, createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { parse } from 'cookie'
import type { Request, Response } from 'express'
import { PrismaService } from '../../database/prisma.module.js'
import { required, visible } from '../catalog/store.js'
import { readySource } from '../catalog/media.js'
import type { Principal } from '../auth/policy.js'
import { disk } from './storage.js'

export function range(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value)
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  return start <= end && start < size ? { start, end } : null
}

export async function send(req: Request, res: Response, key: string, file: string, mime: string) {
  const path = await disk.file(key, file)
  const { size } = await stat(path)
  const video = mime === 'video/mp4'
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'private, no-store', 'Content-Type': mime })
  if (video) res.set('Accept-Ranges', 'bytes')
  const part = video && req.headers.range ? range(req.headers.range, size) : undefined
  if (part === null) {
    res.status(416).set('Content-Range', 'bytes */' + size).end()
    return false
  }
  if (part) res.status(206).set('Content-Range', 'bytes ' + part.start + '-' + part.end + '/' + size)
  res.set('Content-Length', String(part ? part.end - part.start + 1 : size))
  if (req.method === 'HEAD') { res.end(); return false }
  try { await pipeline(createReadStream(path, part), res); return !part || part.end - part.start + 1 >= Math.min(size, 16384) }
  catch { res.destroy(); return false }
}

type DemoTicket = { episode: string, asset: string, expires: number, started?: never }
type Ticket = Principal & { episode: string, preview: boolean, asset: string, expires: number, started?: number }
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const ttl = 900000

@Injectable()
export class Playback {
  private readonly demos = new Map<string, DemoTicket>()
  private readonly tickets = new Map<string, Ticket>()
  constructor(private readonly prisma: PrismaService) {}

  private async episode(id: string, preview: boolean) {
    const published = preview ? { deletedAt: null } : visible
    const row = required(await this.prisma.client.episode.findFirst({
      where: { id, ...published, season: { ...published, movie: published } },
      select: {
        id: true, durationSeconds: true, season: { select: { movie: { select: { slug: true } } } },
        sources: { where: readySource, select: {
          type: true, height: true, bitrate: true, assetId: true, asset: { select: { checksum: true, storageKey: true } },
        }, orderBy: { height: 'desc' } },
        subtitles: { where: { deletedAt: null, state: 'READY', asset: {
          kind: 'SUBTITLE', state: 'READY', isPublic: false, deletedAt: null,
        } }, select: { id: true, assetId: true, language: true, label: true, asset: { select: { storageKey: true } } } },
      },
    }))
    const source = row.sources.find(s => s.type === 'MP4')
    if (!source || !row.sources.some(s => s.type === 'HLS_MASTER') || row.sources.some(s => s.assetId !== source.assetId)) {
      throw new NotFoundException()
    }
    return { ...row, source }
  }

  async issue(user: Principal, id: string, preview: boolean, res: Response) {
    if (user.role !== 'ADMIN') await available(this.prisma.client)
    if (preview && user.role !== 'ADMIN') throw new ForbiddenException()
    const row = await this.episode(id, preview)
    for (const name of ['video.mp4', 'master.m3u8']) await disk.file(row.source.asset.storageKey, name)
    const now = Date.now()
    for (const [k, value] of this.tickets) if (value.expires <= now) this.tickets.delete(k)
    if (this.tickets.size >= 5000) throw new ConflictException()
    const token = randomBytes(32).toString('base64url')
    const path = '/media/playback/' + row.id + '/'
    this.tickets.set(hash(token), { ...user, episode: row.id, asset: row.source.assetId, preview, expires: now + ttl })
    res.cookie('moviex_play', token, { path, httpOnly: true, sameSite: 'strict', maxAge: ttl, secure: false })
    return this.describe(row, path, ttl)
  }

  private describe(row: Awaited<ReturnType<Playback['episode']>>, path: string, lifetime: number) {
    return {
      episodeId: row.id, movieSlug: row.season.movie.slug, expiresIn: Math.floor(lifetime / 1000), durationSeconds: row.durationSeconds,
      sources: row.sources.map(({ type, bitrate, height }) => ({
        type, height, bitrate, url: path + (type === 'MP4' ? 'video.mp4' : type === 'HLS_MASTER' ? 'master.m3u8' : height + '.m3u8'),
      })),
      subtitles: row.subtitles.map(({ id, language, label }) => ({ language, label, url: path + id + '.vtt' })),
    }
  }

  private async demo(id: string) {
    const rule = demoRights().find(r => r.episodeId === id)
    if (!rule) throw new ForbiddenException()
    await available(this.prisma.client)
    const row = await this.episode(id, false)
    if (row.source.assetId !== rule.assetId || row.source.asset.checksum !== rule.checksum ||
        Date.parse(rule.expires) <= Date.now()) throw new ForbiddenException()
    row.subtitles = row.subtitles.filter(s => rule.subtitles.some(t => t.id === s.id && t.assetId === s.assetId))
    return { row, until: Date.parse(rule.expires) }
  }

  async issueDemo(id: string, res: Response) {
    const { row, until } = await this.demo(id)
    for (const name of ['video.mp4', 'master.m3u8']) await disk.file(row.source.asset.storageKey, name)
    const now = Date.now()
    const duration = Math.min(ttl, until - now)
    if (duration < 1000) throw new ForbiddenException()
    for (const [key, value] of this.demos) if (value.expires <= now) this.demos.delete(key)
    if (this.demos.size >= 1000) throw new ConflictException()
    const token = randomBytes(32).toString('base64url')
    const path = '/media/demo/' + id + '/'
    this.demos.set(hash(token), { episode: id, asset: row.source.assetId, expires: now + duration })
    res.cookie('moviex_demo', token, { path, httpOnly: true, sameSite: 'strict', maxAge: duration, secure: res.req.secure })
    return this.describe(row, path, duration)
  }

  private async demoContext(req: Request, id: string) {
    const ticket = this.demos.get(hash(parse(req.headers.cookie ?? '').moviex_demo ?? ''))
    if (!ticket || ticket.episode !== id || ticket.expires <= Date.now()) throw new UnauthorizedException()
    const { row } = await this.demo(id)
    if (ticket.asset !== row.source.assetId) throw new UnauthorizedException()
    return { row, ticket }
  }

  private async context(req: Request, id: string) {
    const ticket = this.tickets.get(hash(parse(req.headers.cookie ?? '').moviex_play ?? ''))
    if (!ticket || ticket.episode !== id || ticket.expires <= Date.now()) throw new UnauthorizedException()
    const session = await this.prisma.client.refreshSession.findFirst({
      where: { familyId: ticket.familyId, userId: ticket.id, rotatedAt: null, revokedAt: null, expiresAt: { gt: new Date() },
        user: { role: ticket.role, state: 'ACTIVE', verifiedAt: { not: null }, lockedAt: null, deletedAt: null } },
      select: { id: true },
    })
    if (!session) throw new UnauthorizedException()
    if (ticket.role !== 'ADMIN') await available(this.prisma.client)
    const row = await this.episode(id, ticket.preview)
    if (row.source.assetId !== ticket.asset) throw new UnauthorizedException()
    return { row, ticket }
  }

  async stream(req: Request, res: Response, id: string, name: string, demo = false) {
    const { row, ticket } = await (demo ? this.demoContext(req, id) : this.context(req, id))
    const sub = row.subtitles.find(s => s.id + '.vtt' === name)
    if (sub) return send(req, res, sub.asset.storageKey, 'track.vtt', 'text/vtt; charset=utf-8')
    const variant = /^(\d+)(?:\.m3u8|-\d{5}\.ts)$/.exec(name)
    if (name !== 'master.m3u8' && name !== 'video.mp4' &&
        !(variant && row.sources.some(s => s.type === 'HLS_VARIANT' && String(s.height) === variant[1]))) throw new NotFoundException()
    const mime = name.endsWith('.ts') ? 'video/mp2t' : name === 'video.mp4' ? 'video/mp4' : 'application/vnd.apple.mpegurl'
    const started = Date.now()
    if (await send(req, res, row.source.asset.storageKey, name, mime) && !demo && mime.startsWith('video/')) ticket.started ??= started
  }

  async view(req: Request, id: string) {
    const { ticket, row } = await this.context(req, id)
    if (ticket.preview) throw new ForbiddenException()
    if (!ticket.started || Date.now() - ticket.started < Math.min(30, (row.durationSeconds ?? 60) / 2) * 1000) {
      throw new ConflictException()
    }
    const db = this.prisma.client
    const first = required(await db.refreshSession.findFirst({
      where: { familyId: ticket.familyId, userId: ticket.id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true },
    }))
    const result = await db.movieViewEvent.createMany({
      data: [{ sessionId: first.id, episodeId: id, bucket: Math.floor(Date.now() / 1800000) }], skipDuplicates: true,
    })
    return { counted: result.count === 1 }
  }
}
