import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Patch, Query } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsEnum, IsIn, IsOptional, Length, Matches, ValidateIf } from 'class-validator'
import { ReportState, ReportType } from '../../generated/prisma/client.js'
import { Current, type Principal } from '../auth/policy.js'
import { Admin, Paginated } from '../catalog/http.js'
import { Page, Search } from '../catalog/catalog.dto.js'
import { pageOf, paging, required } from '../catalog/store.js'
import { active, AdminStore, newest } from './store.js'
import { audit } from '../../common/audit.js'

const identifier = /^[a-zA-Z0-9_-]{1,36}$/
class Feedback extends Search {
  @ApiPropertyOptional() @IsOptional() @Matches(identifier) movieId?: string
  @ApiPropertyOptional() @IsOptional() @Matches(identifier) userId?: string
}
class Comments extends Feedback {
  @ApiPropertyOptional({ enum: ['visible','hidden','deleted'] }) @IsOptional()
  @IsIn(['visible','hidden','deleted']) status?: string
}
class Ratings extends Feedback {
  @ApiPropertyOptional({ enum: ['active','deleted'] }) @IsOptional()
  @IsIn(['active','deleted']) status?: string
}
class Visibility {
  @ApiProperty({ example: true }) @IsBoolean() hidden!: boolean
}
const reasons = ['SPAM','ABUSE','MANIPULATION']
class Removal {
  @ApiProperty({ enum: reasons }) @IsIn(reasons) reason!: string
}
class Reports extends Page {
  @ApiPropertyOptional({ enum: ['movie','comment'], default: 'movie' }) @IsIn(['movie','comment']) target = 'movie'
  @ApiPropertyOptional({ enum: ReportState }) @IsOptional() @IsEnum(ReportState) state?: ReportState
  @ApiPropertyOptional({ enum: ReportType }) @IsOptional() @IsEnum(ReportType) type?: ReportType
  @ApiPropertyOptional() @IsOptional() @Matches(identifier) assigneeId?: string
}
class Review {
  @ApiProperty({ enum: ['PROCESSING','RESOLVED','REJECTED'] })
  @IsIn(['PROCESSING','RESOLVED','REJECTED']) state!: ReportState
  @ApiPropertyOptional() @ValidateIf((_, v) => v !== undefined) @Matches(identifier) assigneeId?: string
  @ApiPropertyOptional() @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) @Matches(/^[^<>]+$/) adminNote?: string
}

@Admin('comments')
@Controller('admin/comments')
export class CommentAdmin {
  constructor(private readonly store: AdminStore) {}

  @Get() @Paginated('Lọc theo trạng thái riêng của bình luận, tìm trong nội dung')
  async list(@Query() query: Comments) {
    const { movieId, userId, status, q } = query
    const where = { movieId, userId, body: q ? { contains: q } : undefined,
      deletedAt: status === 'deleted' ? { not: null } : status ? null : undefined,
      hiddenAt: status === 'hidden' ? { not: null } : status === 'visible' ? null : undefined }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.comment.findMany({ where, ...paging(query), orderBy: newest }), db.comment.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return required(await this.store.db.comment.findUnique({ where: { id } }))
  }

  @Patch(':id')
  visibility(@Current() actor: Principal, @Param('id') id: string, @Body() data: Visibility) {
    return this.change(actor, id, data.hidden ? 'hide' : 'unhide')
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.change(actor, id, 'delete')
  }

  private change(actor: Principal, id: string, action: string) {
    return this.store.write(actor, async tx => {
      const before = required(await tx.comment.findFirst({ where: { id, deletedAt: null } }))
      const data = action === 'delete' ? { deletedAt: new Date() } : { hiddenAt: action === 'hide' ? new Date() : null }
      const after = await tx.comment.update({ where: { id }, data })
      await audit(tx, actor.id, 'comment.' + action, 'Comment', id, before, after)
      return after
    })
  }
}

@Admin('ratings')
@Controller('admin/ratings')
export class RatingAdmin {
  constructor(private readonly store: AdminStore) {}

  @Get() @Paginated('Tìm theo tên phim, lọc theo người dùng hoặc phim')
  async list(@Query() query: Ratings) {
    const { movieId, userId, status, q } = query
    const where = { movieId, userId, movie: q ? { title: { contains: q } } : undefined,
      deletedAt: status === 'deleted' ? { not: null } : status ? null : undefined }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.rating.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { userId: 'asc' }, { movieId: 'asc' }] }),
      db.rating.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Patch(':movieId/:userId/remove')
  remove(@Current() actor: Principal, @Param('movieId') movieId: string, @Param('userId') userId: string,
    @Body() input: Removal) {
    return this.store.write(actor, async tx => {
      const before = required(await tx.rating.findFirst({ where: { movieId, userId, deletedAt: null } }))
      const after = await tx.rating.update({ where: { userId_movieId: { movieId, userId } }, data: { deletedAt: new Date() } })
      await audit(tx, actor.id, 'rating.remove', 'Rating', before.movieId + '/' + before.userId, before, { ...after, ...input })
      return after
    })
  }
}

@Admin('reports')
@Controller('admin/reports')
export class ReportAdmin {
  constructor(private readonly store: AdminStore) {}

  @Get() @Paginated('Hàng đợi theo loại đối tượng, trạng thái, lý do và người xử lý')
  async list(@Query() query: Reports) {
    const { state, type, assigneeId, target } = query
    const where = { state, type, assigneeId }
    const options = { where, orderBy: newest, ...paging(query) }
    const db = this.store.db
    return db.$transaction(async tx => target === 'movie'
      ? pageOf(await tx.movieReport.findMany(options), await tx.movieReport.count({ where }), query)
      : pageOf(await tx.commentReport.findMany(options), await tx.commentReport.count({ where }), query))
  }

  @Patch(':target/:id')
  review(@Current() actor: Principal, @Param('target') target: string, @Param('id') id: string, @Body() input: Review) {
    if (!['movie','comment'].includes(target)) throw new BadRequestException()
    return this.store.write(actor, async tx => {
      const movie = target === 'movie'
      const where = { id }
      const before = required(movie ? await tx.movieReport.findUnique({ where }) : await tx.commentReport.findUnique({ where }))
      if (before.state !== 'PROCESSING' && !(before.state === 'PENDING' && input.state === 'PROCESSING')) {
        throw new ConflictException()
      }
      const assigneeId = input.assigneeId ?? before.assigneeId ?? actor.id
      if (!await tx.user.count({ where: { id: assigneeId, ...active, role: 'ADMIN' } })) throw new BadRequestException()
      const data = { ...input, assigneeId }
      const after = movie ? await tx.movieReport.update({ where, data }) : await tx.commentReport.update({ where, data })
      const flags = (row: typeof before) => ({ state: row.state, assigned: !!row.assigneeId, hasNote: !!row.adminNote })
      await audit(tx, actor.id, 'report.review', movie ? 'MovieReport' : 'CommentReport', id, flags(before), flags(after))
      return after
    })
  }
}
