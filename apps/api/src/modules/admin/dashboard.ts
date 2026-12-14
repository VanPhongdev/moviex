import { BadRequestException, Controller, Get, Query } from '@nestjs/common'
import { ApiOkResponse, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsIn, IsOptional, Length, Matches } from 'class-validator'
import { Prisma } from '../../generated/prisma/client.js'
import { Admin, Paginated } from '../catalog/http.js'
import { Page } from '../catalog/catalog.dto.js'
import { pageOf, paging, visible, type Tx } from '../catalog/store.js'
import { AdminStore, newest } from './store.js'
import { safeAudit } from '../../common/audit.js'

class Period extends Page {
  @ApiPropertyOptional({ example: '2026-12-01T00:00:00Z' }) @IsOptional()
  @IsDateString({ strict: true }) @Matches(/^[1-9]\d{3}-.*T.*Z$/) from?: string
  @ApiPropertyOptional({ example: '2026-12-15T00:00:00Z' }) @IsOptional()
  @IsDateString({ strict: true }) @Matches(/^[1-9]\d{3}-.*T.*Z$/) to?: string
}
class DashboardQuery extends Period {
  @ApiPropertyOptional({ enum: ['day','week','month'] }) @IsIn(['day','week','month']) granularity = 'day'
}
class AuditQuery extends Period {
  @ApiPropertyOptional() @IsOptional() @Length(1, 36) actorId?: string
  @ApiPropertyOptional({ example: 'user.role' }) @IsOptional() @Length(1, 100) action?: string
  @ApiPropertyOptional() @IsOptional() @Length(1, 100) targetType?: string
  @ApiPropertyOptional() @IsOptional() @Length(1, 100) targetId?: string
}

function period(query: Period) {
  const lt = query.to ? new Date(query.to) : new Date()
  const gte = query.from ? new Date(query.from) : new Date(+lt - 30 * 86400000)
  if (!(gte < lt && +lt - +gte <= 366 * 86400000)) throw new BadRequestException()
  return { gte, lt }
}

async function charts(tx: Tx, query: DashboardQuery, { gte, lt }: ReturnType<typeof period>) {
  const bucket = query.granularity === 'month' ? Prisma.sql`DATE_FORMAT(createdAt,'%Y-%m-01')`
    : query.granularity === 'week' ? Prisma.sql`DATE_FORMAT(DATE_SUB(createdAt, INTERVAL WEEKDAY(createdAt) DAY),'%Y-%m-%d')`
    : Prisma.sql`DATE_FORMAT(createdAt,'%Y-%m-%d')`
  const interval = Prisma.sql`createdAt >= ${gte} AND createdAt < ${lt}`
  type Point = { bucket: string, count: bigint }
  const views = await tx.$queryRaw<Point[]>`SELECT ${bucket} AS bucket, COUNT(*) AS count
    FROM MovieViewEvent WHERE ${interval} GROUP BY 1 ORDER BY 1`
  const registrations = await tx.$queryRaw<Point[]>`SELECT ${bucket} AS bucket, COUNT(*) AS count
    FROM User WHERE ${interval} AND deletedAt IS NULL GROUP BY 1 ORDER BY 1`
  const points = (rows: Point[]) => rows.map(row => ({ bucket: row.bucket, count: Number(row.count) }))
  return { views: points(views), registrations: points(registrations) }
}

async function ranking(tx: Tx, page: Page, { gte, lt }: ReturnType<typeof period>, ratings: boolean) {
  const { take, skip } = paging(page)
  const source = ratings ? Prisma.sql`Rating r JOIN Movie m ON m.id=r.movieId
    WHERE r.deletedAt IS NULL AND r.createdAt >= ${gte} AND r.createdAt < ${lt}`
    : Prisma.sql`MovieViewEvent v JOIN Episode e ON e.id=v.episodeId JOIN Season s ON s.id=e.seasonId
      JOIN Movie m ON m.id=s.movieId WHERE v.createdAt >= ${gte} AND v.createdAt < ${lt}`
  const filtered = Prisma.sql`${source} AND m.deletedAt IS NULL AND m.publishState='PUBLISHED'`
  const avg = ratings ? Prisma.sql`AVG(r.score)` : Prisma.sql`NULL`
  const order = ratings ? Prisma.sql`average DESC,` : Prisma.empty
  const items = await tx.$queryRaw<{ id: string, title: string, count: bigint, average: Prisma.Decimal | null }[]>`
    SELECT m.id,m.title,COUNT(*) AS count,${avg} AS average FROM ${filtered}
    GROUP BY m.id,m.title ORDER BY ${order} count DESC,m.id ASC LIMIT ${take} OFFSET ${skip}`
  const [total] = await tx.$queryRaw<{ n: bigint }[]>`SELECT COUNT(DISTINCT m.id) AS n FROM ${filtered}`
  return pageOf(items.map(({ count, average, ...movie }) => ({ ...movie, count: Number(count),
    average: ratings ? Number(average) : undefined })), Number(total.n), page)
}

@Admin('dashboard')
@Controller('admin/dashboard')
export class Dashboard {
  constructor(private readonly store: AdminStore) {}

  @Get()
  @ApiOkResponse({ description: 'UTC [from,to), tối đa 366 ngày. Phân trang hai bảng xếp hạng.',
    schema: { example: { granularity: 'day', views: 2, newUsers: 1,
      charts: { views: [{ bucket: '2026-12-01', count: 2 }], registrations: [{ bucket: '2026-12-01', count: 1 }] } } } })
  get(@Query() query: DashboardQuery) {
    const range = period(query)
    return this.store.db.$transaction(async tx => {
      const chart = await charts(tx, query, range)
      const genres = await tx.genre.findMany({ where: { deletedAt: null }, orderBy: { id: 'asc' },
        select: { id: true, name: true, _count: { select: { movies: { where: { movie: visible } } } } } })
      const pending = { where: { state: 'PENDING' as const } }
      const live = { deletedAt: null }
      return {
        from: range.gte, to: range.lt, granularity: query.granularity,
        totalUsers: await tx.user.count({ where: live }),
        newUsers: chart.registrations.reduce((n, row) => n + row.count, 0),
        totalMovies: await tx.movie.count({ where: live }), publishedMovies: await tx.movie.count({ where: visible }),
        episodes: await tx.episode.count({ where: { ...live, season: { ...live, movie: live } } }),
        views: chart.views.reduce((n, row) => n + row.count, 0),
        ratings: await tx.rating.count({ where: { ...live, createdAt: range } }),
        comments: await tx.comment.count({ where: { ...live, hiddenAt: null, createdAt: range } }),
        pendingReports: await tx.movieReport.count(pending) + await tx.commentReport.count(pending),
        charts: chart, genres: genres.map(({ _count, ...g }) => ({ ...g, count: _count.movies })),
        topViews: await ranking(tx, query, range, false), topRatings: await ranking(tx, query, range, true),
        recentAudit: (await tx.auditLog.findMany({ orderBy: newest, take: 10 })).map(safeAudit),
      }
    }, { isolationLevel: 'RepeatableRead', timeout: 15000 })
  }
}

@Admin('audit-logs')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly store: AdminStore) {}

  @Get() @Paginated('Nhật ký chỉ đọc, mặc định 30 ngày gần nhất')
  async list(@Query() query: AuditQuery) {
    const { actorId, targetId, action, targetType } = query
    const where = { actorId, targetId, action, targetType, createdAt: period(query) }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.auditLog.findMany({ where, orderBy: newest, ...paging(query) }), db.auditLog.count({ where }),
    ])
    return pageOf(items.map(safeAudit), total, query)
  }
}
