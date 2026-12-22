import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import {
  applyDecorators, BadRequestException, Body, ConflictException, Controller, Delete, Get, Head, HttpCode,
  Module, Param, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCookieAuth, ApiHeader, ApiOperation, ApiProperty, ApiPropertyOptional, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger'
import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator'
import type { Request, Response } from 'express'
import { PrismaModule } from '../../database/prisma.module.js'
import { CookieOrigin, Current, type Principal, Public, Viewing } from '../auth/policy.js'
import { Admin, Paginated } from '../catalog/http.js'
import { Page, Search } from '../catalog/catalog.dto.js'
import { CatalogStore, pageOf, paging, required, visible } from '../catalog/store.js'
import { readySource } from '../catalog/media.js'
import { Assets } from './assets.js'
import { Playback, send } from './playback.js'
import { MediaWorker, statusFields } from './worker.js'
import { limits, multipart, type Kind, type Upload } from './storage.js'

const upload = (avatar = false) => applyDecorators(
  UseInterceptors(multipart(avatar)), ApiConsumes('multipart/form-data'),
  ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } }),
  ApiResponse({ status: 413, description: 'Tệp vượt giới hạn' }),
)

class AssetSearch extends Search {
  @ApiPropertyOptional() @IsOptional() @IsIn(Object.keys(limits).filter(k => k !== 'AVATAR'))
  kind?: Exclude<Kind, 'AVATAR'>
}

class Track {
  @ApiProperty() @Matches(/^[a-zA-Z0-9_-]{1,36}$/) assetId!: string
  @ApiProperty() @Matches(/^[a-z]{2,3}(-[A-Z]{2})?$/) language!: string
  @ApiProperty() @IsString() @Length(1, 64) @Matches(/^[\p{L}\p{N} ._-]+$/u) label!: string
}

@Admin('media')
@Controller('admin')
class AdminMedia {
  constructor(private readonly store: CatalogStore, private readonly assets: Assets) {}

  @Post('media') @upload()
  @ApiQuery({ name: 'kind', enum: Object.keys(limits).filter(k => k !== 'AVATAR') })
  @ApiQuery({ name: 'episodeId', required: false, description: 'Bắt buộc và chỉ dùng cho VIDEO' })
  create(@Current() actor: Principal, @UploadedFile() file: Upload, @Req() req: Request) {
    const { kind, episodeId } = req.query
    const valid = typeof kind === 'string' && kind !== 'AVATAR' && (episodeId === undefined ||
      typeof episodeId === 'string' && /^[a-zA-Z0-9_-]{1,36}$/.test(episodeId))
    return this.assets.upload(actor, (valid ? kind : '') as Kind, file, episodeId as string | undefined)
  }

  @Get('media/:id/preview')
  @ApiOperation({ summary: 'Xem ảnh nội dung READY, kể cả ảnh nháp, không bao gồm avatar' })
  @ApiResponse({ status: 200, content: { 'image/png': { schema: { type: 'string', format: 'binary' } } } })
  async preview(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const asset = required(await this.store.db.mediaAsset.findFirst({ where: {
      id, isPublic: true, state: 'READY', deletedAt: null, mime: 'image/png',
      kind: { in: ['POSTER', 'BACKDROP', 'PORTRAIT', 'THUMBNAIL', 'BANNER', 'LOGO', 'FAVICON'] },
    } }))
    return send(req, res, asset.storageKey, 'image.png', asset.mime)
  }

  @Delete('media/:id')
  remove(@Current() actor: Principal, @Param('id') id: string) { return this.assets.remove(actor, id) }

  @Get('media') @Paginated('Tài nguyên nội dung và số tham chiếu để kiểm tra trước khi dọn')
  async list(@Query() page: AssetSearch) {
    const db = this.store.db
    const where = { deletedAt: null, id: { contains: page.q }, kind: page.kind ?? { not: 'AVATAR' as const } }
    const [rows, total, icons] = await db.$transaction([
      db.mediaAsset.findMany({ where, ...paging(page), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, kind: true, state: true, sizeBytes: true, createdAt: true, mime: true, _count: true },
      }),
      db.mediaAsset.count({ where }),
      db.systemSetting.findMany({ where: { key: { in: ['LOGO', 'FAVICON'] } } }),
    ])
    return pageOf(rows.map(({ sizeBytes, _count, ...row }) => ({
      ...row, sizeBytes: String(sizeBytes), references: Object.values(_count).reduce((n, value) => n + value, 0) +
        icons.filter(icon => icon.value === row.id).length,
    })), total, page)
  }

  @Get('media/metrics')
  async metrics() {
    const db = this.store.db
    return {
      jobs: await db.transcodeJob.groupBy({ by: ['state'], _count: true }),
      readySources: await db.videoSource.count({ where: readySource }),
      readyEpisodes: await db.episode.count({ where: { sources: { some: { ...readySource, type: 'MP4' } } } }),
    }
  }

  @Get('jobs') @Paginated('Tiến trình chuyển mã mới nhất')
  async jobs(@Query() page: Page) {
    const db = this.store.db
    const [rows, total] = await db.$transaction([
      db.transcodeJob.findMany({ ...paging(page), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: statusFields }),
      db.transcodeJob.count(),
    ])
    return pageOf(rows, total, page)
  }

  @Get('jobs/:id')
  @ApiResponse({ status: 200, schema: { type: 'object', properties: {
    id: { type: 'string' }, episodeId: { type: 'string' }, inputId: { type: 'string' },
    state: { type: 'string', enum: ['PENDING', 'PROCESSING', 'READY', 'FAILED', 'CANCELLED'] },
    progress: { type: 'integer', minimum: 0, maximum: 100 }, attempts: { type: 'integer' },
    probe: { type: 'object', nullable: true }, errorCode: { type: 'string', nullable: true },
    startedAt: { type: 'string', format: 'date-time', nullable: true },
    finishedAt: { type: 'string', format: 'date-time', nullable: true },
  } } })
  async status(@Param('id') id: string) {
    return required(await this.store.db.transcodeJob.findUnique({ where: { id }, select: statusFields }))
  }

  @Post('jobs/:id/cancel') @HttpCode(200)
  cancel(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'TranscodeJob', 'cancel', id, async tx => {
      const changed = await tx.transcodeJob.updateMany({ where: { id, state: { in: ['PENDING', 'PROCESSING'] } },
        data: { state: 'CANCELLED', finishedAt: new Date() } })
      if (!changed.count) throw new ConflictException()
      await tx.mediaAsset.updateMany({ where: { jobs: { some: { id } } }, data: { state: 'CANCELLED' } })
      return tx.transcodeJob.findUniqueOrThrow({ where: { id }, select: statusFields })
    })
  }

  @Post('jobs/:id/retry') @HttpCode(200)
  retry(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'TranscodeJob', 'retry', id, async tx => {
      const job = required(await tx.transcodeJob.findUnique({ where: { id } }))
      if (!['FAILED', 'CANCELLED'].includes(job.state) || await tx.transcodeJob.count({
        where: { episodeId: job.episodeId, state: { in: ['PROCESSING', 'PENDING'] } },
      })) throw new ConflictException()
      await tx.mediaAsset.update({ where: { id: job.inputId }, data: { state: 'PENDING' } })
      return tx.transcodeJob.update({ where: { id }, data: {
        state: 'PENDING', attempts: 0, progress: 0, errorCode: null, startedAt: null, finishedAt: null,
      }, select: statusFields })
    })
  }

  @Get('episodes/:id/sources')
  async sources(@Param('id') id: string) {
    return required(await this.store.db.episode.findUnique({ where: { id }, select: {
      id: true, durationSeconds: true, thumbnailId: true, subtitles: true, sources: true,
      jobs: { select: statusFields, orderBy: { createdAt: 'desc' } },
    } }))
  }

  @Put('episodes/:id/subtitles')
  subtitle(@Current() actor: Principal, @Param('id') episodeId: string, @Body() data: Track) {
    return this.store.write(actor, 'Subtitle', 'map', async tx => {
      required(await tx.episode.findFirst({ where: { id: episodeId, deletedAt: null, season: { deletedAt: null, movie: { deletedAt: null } } } }))
      required(await tx.mediaAsset.findFirst({ where: {
        id: data.assetId, kind: 'SUBTITLE', deletedAt: null, state: 'READY', isPublic: false,
      } }))
      const { language, label } = data
      return tx.subtitle.upsert({
        where: { episodeId_language_label: { episodeId, language, label } },
        create: { ...data, episodeId, state: 'READY' }, update: { assetId: data.assetId, state: 'READY', deletedAt: null },
      })
    })
  }

  @Delete('episodes/:id/subtitles/:track')
  unmap(@Current() actor: Principal, @Param('id') episodeId: string, @Param('track') id: string) {
    return this.store.modify(actor, 'Subtitle', 'unmap', id, tx => tx.subtitle.delete({ where: { id, episodeId } }))
  }
}

const playbackResponse = () => ApiResponse({ status: 200, schema: { type: 'object', properties: {
    episodeId: { type: 'string' }, movieSlug: { type: 'string' }, expiresIn: { type: 'integer', example: 900 },
    durationSeconds: { type: 'integer' },
    sources: { type: 'array', items: { type: 'object', properties: {
      url: { type: 'string' }, type: { type: 'string', enum: ['MP4', 'HLS_MASTER', 'HLS_VARIANT'] },
      height: { type: 'integer', nullable: true }, bitrate: { type: 'integer', nullable: true },
    } } },
    subtitles: { type: 'array', items: { type: 'object', properties: {
      url: { type: 'string' }, language: { type: 'string' }, label: { type: 'string' },
    } } },
  } } })

@ApiTags('media')
@Public()
@Controller('episodes')
class GuestMedia {
  constructor(private readonly playback: Playback) {}

  @Post(':id/demo-playback') @HttpCode(200) @CookieOrigin() @UseGuards(ThrottlerGuard)
  @ApiHeader({ name: 'Origin', required: true, description: 'WEB_ORIGIN' })
  @ApiOperation({ summary: 'Vé demo HttpOnly Strict tối đa 900 giây, chỉ cho tập trong danh sách quyền' })
  @ApiResponse({ status: 403, description: 'Không có quyền demo hoặc sai Origin' })
  @ApiResponse({ status: 429, description: 'Quá nhiều yêu cầu cấp vé' })
  @playbackResponse()
  grant(@Param('id') id: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (Object.keys(req.query).length || !/^[a-zA-Z0-9_-]{1,36}$/.test(id)) throw new BadRequestException()
    return this.playback.issueDemo(id, res)
  }
}

@ApiTags('media') @ApiBearerAuth()
@Controller()
class AccountMedia {
  constructor(private readonly store: CatalogStore, private readonly assets: Assets, private readonly playback: Playback) {}

  @Post('users/me/avatar') @upload(true)
  avatar(@Current() actor: Principal, @UploadedFile() file: Upload) {
    return this.assets.upload(actor, 'AVATAR', file)
  }

  @Get('users/me/avatar')
  async image(@Current() actor: Principal, @Req() req: Request, @Res() res: Response) {
    const asset = required(await this.store.db.mediaAsset.findFirst({ where: {
      kind: 'AVATAR', uploadedById: actor.id, deletedAt: null, avatars: { some: { id: actor.id } }, state: 'READY',
    } }))
    return send(req, res, asset.storageKey, 'image.png', 'image/png')
  }

  @Delete('users/me/avatar/:id')
  async remove(@Current() actor: Principal, @Param('id') id: string) {
    required(await this.store.db.mediaAsset.findFirst({ where: { id, uploadedById: actor.id, kind: 'AVATAR' } }))
    await this.store.db.user.updateMany({ where: { id: actor.id, avatarId: id }, data: { avatarId: null } })
    return this.assets.remove(actor, id)
  }

  @Post('episodes/:id/playback') @HttpCode(200)
  @ApiQuery({ name: 'preview', required: false, enum: ['true', 'false'] })
  @ApiOperation({ summary: 'Cấp mới hoặc gia hạn cookie HttpOnly 900 giây và trả URL cùng origin' })
  @playbackResponse()
  issue(@Current() user: Principal, @Param('id') id: string, @Query('preview') preview: string | undefined,
    @Res({ passthrough: true }) res: Response) {
    if (preview !== undefined && !['true', 'false'].includes(preview)) throw new BadRequestException()
    return this.playback.issue(user, id, preview === 'true', res)
  }
}

@ApiTags('media')
@Public()
@Controller('media')
class Files {
  constructor(private readonly store: CatalogStore, private readonly playback: Playback) {}

  @Get('artwork/:id')
  async art(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const now = new Date()
    const icons = await this.store.db.systemSetting.findMany({ where: { key: { in: ['LOGO', 'FAVICON'] } } })
    const asset = required(await this.store.db.mediaAsset.findFirst({ where: {
      id, isPublic: true, state: 'READY', deletedAt: null, mime: 'image/png',
      OR: [
        { kind: { in: ['LOGO', 'FAVICON'] }, id: { in: icons.flatMap(x => typeof x.value === 'string' ? [x.value] : []) } },
        { kind: 'POSTER', posters: { some: visible } }, { kind: 'BACKDROP', backdrops: { some: visible } },
        { kind: 'PORTRAIT', portraits: { some: { deletedAt: null } } },
        { kind: 'THUMBNAIL', thumbnails: { some: { ...visible, season: { ...visible, movie: visible } } } },
        { kind: 'BANNER', banners: { some: { enabled: true, deletedAt: null, movie: visible, activeFrom: { lte: now },
          OR: [{ activeTo: null }, { activeTo: { gt: now } }] } } },
      ],
    } }))
    return send(req, res, asset.storageKey, 'image.png', asset.mime)
  }

  @Viewing() @Get('trailers/:id')
  async trailer(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const asset = required(await this.store.db.mediaAsset.findFirst({ where: {
      id, kind: 'TRAILER', isPublic: true, state: 'READY', deletedAt: null, trailers: { some: visible },
    } }))
    return send(req, res, asset.storageKey, 'video.mp4', 'video/mp4')
  }

  @Head('demo/:id/:file') @ApiCookieAuth('demo')
  demoHead(@Param('id') id: string, @Param('file') file: string, @Req() req: Request, @Res() res: Response) {
    return this.playback.stream(req, res, id, file, true)
  }

  @Get('demo/:id/:file') @ApiCookieAuth('demo')
  @ApiResponse({ status: 206, description: 'Range MP4' })
  @ApiResponse({ status: 416, description: 'Range không hợp lệ' })
  demoGet(@Param('id') id: string, @Param('file') file: string, @Req() req: Request, @Res() res: Response) {
    return this.playback.stream(req, res, id, file, true)
  }

  @Head('playback/:id/:file') @ApiCookieAuth('playback')
  head(@Param('id') id: string, @Param('file') file: string, @Req() req: Request, @Res() res: Response) {
    return this.playback.stream(req, res, id, file)
  }

  @Get('playback/:id/:file') @ApiCookieAuth('playback')
  @ApiHeader({ name: 'Range', required: false, example: 'bytes=0-1023' })
  @ApiResponse({ status: 200, description: 'MP4, HLS, TS hoặc WebVTT' })
  @ApiResponse({ status: 206, description: 'Một khoảng byte MP4' })
  @ApiResponse({ status: 416, description: 'Range sai hoặc ngoài tệp' })
  @ApiResponse({ status: 401, description: 'Ticket hoặc phiên không hợp lệ' })
  stream(@Param('id') id: string, @Param('file') file: string, @Req() req: Request, @Res() res: Response) {
    return this.playback.stream(req, res, id, file)
  }

  @Post('playback/:id/view') @HttpCode(200) @CookieOrigin() @ApiCookieAuth('playback')
  @ApiHeader({ name: 'Origin', required: true, description: 'WEB_ORIGIN' })
  @ApiOperation({ summary: 'Ghi tối đa một lượt mỗi phiên, tập và cửa sổ 30 phút' })
  view(@Param('id') id: string, @Req() req: Request) { return this.playback.view(req, id) }
}

@Module({
  imports: [PrismaModule, ThrottlerModule.forRoot([{ ttl: 60000, limit: 30 }])], controllers: [GuestMedia, AdminMedia, AccountMedia, Files], providers: [Assets, MediaWorker, Playback],
})
export class MediaModule {}
