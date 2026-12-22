import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Post, HttpCode, Put, Query } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiResponse } from '@nestjs/swagger'
import { Prisma } from '../../generated/prisma/client.js'
import { Current, type Principal } from '../auth/policy.js'
import { Browse, Page } from '../catalog/catalog.dto.js'
import { Paginated } from '../catalog/http.js'
import { readySource } from '../catalog/media.js'
import { PublicMovies } from '../catalog/movies/public.service.js'
import { pageOf, required, visible, type Tx } from '../catalog/store.js'
import { ActivityStore, published } from './activity.store.js'
import { BookmarkBatch, BookmarkStates, BookmarkDto, HistoryQuery, limit, member, Progress, ResumeDto } from './activity.dto.js'

const playable = { ...visible, season: { ...visible, movie: visible }, sources: { some: { ...readySource, type: 'MP4' as const } } }
const sql = Prisma.sql

async function revision(tx: Tx, id: string) {
  return (await tx.user.findUniqueOrThrow({ where: { id }, select: { historyRevision: true } })).historyRevision
}

async function duration(tx: Tx, id: string) {
  return required(required(await tx.episode.findFirst({
    where: { id, ...playable }, select: { durationSeconds: true },
  })).durationSeconds)
}

function position(seconds: number, durationSeconds: number) {
  const completed = seconds * 100 >= durationSeconds * 90
  return { seconds, durationSeconds, completed, percent: Math.round(seconds * 10000 / durationSeconds) / 100 }
}

interface HistoryRow {
  posterId: string | null
  backdropId: string | null
  episodeId: string
  movieId: string
  slug: string
  title: string
  seasonNumber: number
  episodeNumber: number
  lastWatchedAt: Date
  seconds: number
  durationSeconds: number
}

@member()
@Controller('users/me')
export class LibraryController {
  constructor(private readonly store: ActivityStore, private readonly movies: PublicMovies) {}

  @Get('bookmarks') @Paginated('Yêu thích, mặc định theo ngày lưu giảm dần')
  favorites(@Current() user: Principal, @Query() query: Browse) {
    return this.movies.list(query, 'all', undefined, { userId: user.id, section: 'bookmarks' })
  }

  @Get('recommendations') @Paginated('Ưu tiên thể loại đã tương tác, hòa điểm xếp theo trending')
  suggestions(@Current() user: Principal, @Query() query: Page) {
    return this.movies.list(query, 'trending', undefined, { userId: user.id, section: 'recommendations' })
  }

  @Post('bookmarks/status') @HttpCode(200) @ApiOkResponse({ type: BookmarkStates })
  batch(@Current() user: Principal, @Body() input: BookmarkBatch) {
    return this.store.read(async tx => {
      const rows = await tx.movie.findMany({
        where: { ...visible, id: { in: [...new Set(input.movieIds)] } },
        select: { id: true, bookmarks: { where: { userId: user.id }, select: { movieId: true } } },
      })
      return { items: rows.map(row => ({ movieId: row.id, saved: row.bookmarks.length > 0 })) }
    })
  }

  @Get('bookmarks/:movieId') @ApiOkResponse({ type: BookmarkDto })
  status(@Current() user: Principal, @Param('movieId') movieId: string) {
    return this.store.read(async tx => {
      await published(tx, movieId)
      return { bookmarked: Boolean(await tx.bookmark.count({ where: { userId: user.id, movieId } })) }
    })
  }

  @Put('bookmarks/:movieId') @limit(40) @ApiOkResponse({ type: BookmarkDto })
  add(@Current() user: Principal, @Param('movieId') movieId: string) {
    return this.store.write(user.id, async tx => {
      await published(tx, movieId)
      await tx.bookmark.createMany({ data: [{ movieId, userId: user.id }], skipDuplicates: true })
      return { bookmarked: true }
    })
  }

  @Delete('bookmarks/:movieId') @ApiOkResponse({ type: BookmarkDto })
  async remove(@Current() user: Principal, @Param('movieId') movieId: string) {
    await this.store.db.bookmark.deleteMany({ where: { userId: user.id, movieId } })
    return { bookmarked: false }
  }

  @Get('history/:episodeId') @ApiOkResponse({ type: ResumeDto })
  @ApiOperation({ summary: 'Đọc revision trước khi lưu. Xem lại từ 0 khi đã hoàn thành.' })
  resume(@Current() user: Principal, @Param('episodeId') episodeId: string) {
    return this.store.read(async tx => {
      const length = await duration(tx, episodeId)
      const row = await tx.watchHistory.findUnique({ where: { userId_episodeId: { userId: user.id, episodeId } } })
      const data = position(Math.min(row?.seconds ?? 0, length), length)
      return { episodeId, ...data, resumeSeconds: data.completed ? 0 : data.seconds,
        revision: await revision(tx, user.id), lastWatchedAt: row?.lastWatchedAt ?? null }
    })
  }

  @Put('history/:episodeId') @limit(20) @ApiOkResponse({ type: ResumeDto })
  @ApiResponse({ status: 409, description: 'Phiên bản cũ, đọc lại tiến độ trước khi quyết định lưu' })
  save(@Current() user: Principal, @Param('episodeId') episodeId: string, @Body() input: Progress) {
    const userId = user.id
    return this.store.write(userId, async tx => {
      const length = await duration(tx, episodeId)
      if (input.seconds > length) throw new BadRequestException()
      const changed = await tx.user.updateMany({ where: { id: userId, historyRevision: input.revision },
        data: { historyRevision: { increment: 1 } } })
      if (!changed.count) throw new ConflictException()
      const data = { ...position(input.seconds, length), revision: input.revision + 1, lastWatchedAt: new Date() }
      await tx.watchHistory.upsert({ where: { userId_episodeId: { userId, episodeId } },
        create: { userId, episodeId, ...data }, update: data })
      return { episodeId, ...data, resumeSeconds: data.completed ? 0 : data.seconds }
    })
  }

  @Delete('history/:episodeId')
  deleteOne(@Current() user: Principal, @Param('episodeId') id: string) { return this.clear(user.id, id) }

  @Delete('history')
  deleteAll(@Current() user: Principal) { return this.clear(user.id) }

  private clear(userId: string, episodeId?: string) {
    return this.store.write(userId, async tx => {
      const { count } = await tx.watchHistory.deleteMany({ where: { userId, episodeId } })
      const row = await tx.user.update({ where: { id: userId }, data: { historyRevision: { increment: 1 } },
        select: { historyRevision: true } })
      return { deleted: count, revision: row.historyRevision }
    })
  }

  @Get('history') @Paginated('Lịch sử từng tập theo thời gian xem')
  history(@Current() user: Principal, @Query() query: HistoryQuery) { return this.rows(user.id, query, false) }

  @Get('continue-watching') @Paginated('Tập xem gần nhất mỗi phim nếu còn dang dở')
  ongoing(@Current() user: Principal, @Query() query: Page) { return this.rows(user.id, query, true) }

  private rows(userId: string, query: HistoryQuery, ongoing: boolean) {
    const cte = sql`WITH recent AS (
      SELECT h.episodeId, m.id movieId, m.slug, m.title, poster.id posterId, backdrop.id backdropId, s.number seasonNumber, e.number episodeNumber,
        h.lastWatchedAt, h.revision, LEAST(h.seconds,e.durationSeconds) seconds, e.durationSeconds,
        ROW_NUMBER() OVER(PARTITION BY m.id ORDER BY h.revision DESC,h.lastWatchedAt DESC,h.episodeId DESC) AS rn
      FROM WatchHistory h JOIN Episode e ON e.id=h.episodeId JOIN Season s ON s.id=e.seasonId JOIN Movie m ON m.id=s.movieId
      LEFT JOIN MediaAsset poster ON poster.id=m.posterId AND poster.isPublic=TRUE AND poster.kind='POSTER'
        AND poster.state='READY' AND poster.deletedAt IS NULL
      LEFT JOIN MediaAsset backdrop ON backdrop.id=m.backdropId AND backdrop.isPublic=TRUE AND backdrop.kind='BACKDROP'
        AND backdrop.state='READY' AND backdrop.deletedAt IS NULL
      WHERE h.userId=${userId} AND e.durationSeconds>0 AND e.deletedAt IS NULL AND s.deletedAt IS NULL AND m.deletedAt IS NULL
        AND e.publishState='PUBLISHED' AND s.publishState='PUBLISHED' AND m.publishState='PUBLISHED'
        AND EXISTS (SELECT 1 FROM VideoSource v JOIN MediaAsset a ON a.id=v.assetId
          WHERE v.episodeId=e.id AND v.state='READY' AND v.type='MP4' AND v.deletedAt IS NULL
            AND a.kind='VIDEO' AND a.state='READY' AND a.deletedAt IS NULL AND a.isPublic=FALSE)
        ${query.q ? sql`AND (LOCATE(${query.q},m.title)>0 OR LOCATE(${query.q},m.originalTitle)>0)` : Prisma.empty}
        ${query.movieId ? sql`AND m.id=${query.movieId}` : Prisma.empty}
        ${query.kind ? sql`AND m.kind=${query.kind}` : Prisma.empty}
    )`
    const where = ongoing ? sql`WHERE rn=1 AND seconds>0 AND seconds*100<durationSeconds*90`
      : query.status === 'completed' ? sql`WHERE seconds*100>=durationSeconds*90`
      : query.status === 'unfinished' ? sql`WHERE seconds*100<durationSeconds*90` : Prisma.empty
    const order = query.sort === 'oldest' ? sql`revision,lastWatchedAt,episodeId` : sql`revision DESC,lastWatchedAt DESC,episodeId DESC`
    return this.store.read(async tx => {
      const [count] = await tx.$queryRaw<{total: bigint}[]>(sql`${cte} SELECT COUNT(*) total FROM recent ${where}`)
      const rows = await tx.$queryRaw<HistoryRow[]>(sql`${cte} SELECT episodeId,movieId,slug,title,posterId,backdropId,seasonNumber,episodeNumber,
        lastWatchedAt,seconds,durationSeconds FROM recent ${where} ORDER BY ${order}
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`)
      const items = rows.map(row => ({ ...row, ...position(Number(row.seconds), row.durationSeconds) }))
      return { ...pageOf(items, Number(count.total), query), revision: await revision(tx, userId) }
    })
  }

  @Get('stats')
  stats(@Current() user: Principal) {
    const userId = user.id
    return this.store.read(async tx => ({
      bookmarks: await tx.bookmark.count({ where: { userId, movie: visible } }),
      watchedEpisodes: await tx.watchHistory.count({ where: { userId, episode: playable, seconds: { gt: 0 } } }),
      ratings: await tx.rating.count({ where: { userId, movie: visible, deletedAt: null } }),
      comments: await tx.comment.count({ where: { userId, movie: visible, hiddenAt: null, deletedAt: null,
        OR: [{ parentId: null }, { parent: { deletedAt: null, hiddenAt: null } }] } }),
    }))
  }
}
