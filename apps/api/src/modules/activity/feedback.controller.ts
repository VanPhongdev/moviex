import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Tx } from '../catalog/store.js'
import { pageOf, paging, required, visible } from '../catalog/store.js'
import { Current, Public, Viewing, type Principal } from '../auth/policy.js'
import { Page } from '../catalog/catalog.dto.js'
import { Paginated } from '../catalog/http.js'
import { OwnComments, EditComment, limit, member, NewComment, RatingDto, Report, Score } from './activity.dto.js'
import { ActivityStore, published } from './activity.store.js'
import { reply } from './events.js'

const shown = { deletedAt: null, hiddenAt: null }
const readable = { ...shown, movie: visible, OR: [{ parentId: null }, { parent: shown }] }
const commentFields = {
  id: true, movieId: true, parentId: true, body: true, createdAt: true, updatedAt: true,
  user: { select: { displayName: true } },
} as const
const reportFields = { id: true, type: true, state: true, description: true, createdAt: true, updatedAt: true }

async function summary(tx: Tx, userId: string, movieId: string) {
  const where = { movieId, deletedAt: null }
  const mine = await tx.rating.findFirst({ where: { ...where, userId }, select: { score: true } })
  const ratings = await tx.rating.aggregate({ where, _count: true, _avg: { score: true } })
  return { score: mine?.score ?? null, ratingCount: ratings._count, ratingAverage: ratings._avg.score }
}

@ApiTags('feedback')
@Viewing()
@Controller('movies')
export class PublicFeedback {
  constructor(private readonly store: ActivityStore) {}

  @Public() @Get(':movieId/comments') @Paginated('Bình luận và phản hồi hiển thị, mới nhất trước')
  comments(@Param('movieId') movieId: string, @Query() page: Page) {
    return this.store.read(async tx => {
      await published(tx, movieId)
      const where = { movieId, ...readable }
      const items = await tx.comment.findMany({ where, ...paging(page), select: commentFields,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })
      return pageOf(items, await tx.comment.count({ where }), page)
    })
  }

  @Public() @Get(':movieId/ratings') @Paginated('Điểm và tên hiển thị, mới cập nhật trước')
  ratings(@Param('movieId') movieId: string, @Query() page: Page) {
    return this.store.read(async tx => {
      await published(tx, movieId)
      const where = { movieId, deletedAt: null }
      const items = await tx.rating.findMany({ where, ...paging(page),
        orderBy: [{ updatedAt: 'desc' }, { userId: 'desc' }],
        select: { score: true, updatedAt: true, user: { select: { displayName: true } } } })
      const aggregate = await tx.rating.aggregate({ where, _count: true, _avg: { score: true } })
      return { ...pageOf(items, aggregate._count, page), ratingAverage: aggregate._avg.score }
    })
  }
}

async function commentsEnabled(tx: Tx) {
  const setting = await tx.systemSetting.findUnique({ where: { key: 'COMMENTS_ENABLED' } })
  if (setting?.value === false) throw new ConflictException()
}

@member()
@Controller()
export class FeedbackController {
  constructor(private readonly store: ActivityStore) {}

  @Get('movies/:movieId/rating') @ApiOkResponse({ type: RatingDto })
  rating(@Current() user: Principal, @Param('movieId') movieId: string) {
    return this.store.read(async tx => {
      await published(tx, movieId)
      return summary(tx, user.id, movieId)
    })
  }

  @Put('movies/:movieId/rating') @limit() @ApiOkResponse({ type: RatingDto })
  rate(@Current() user: Principal, @Param('movieId') movieId: string, @Body() input: Score) {
    const userId = user.id
    return this.store.write(userId, async tx => {
      await published(tx, movieId)
      await tx.rating.upsert({ where: { userId_movieId: { userId, movieId } },
        create: { movieId, userId, score: input.score }, update: { score: input.score, deletedAt: null } })
      return summary(tx, userId, movieId)
    })
  }

  @Delete('movies/:movieId/rating') @limit() @ApiOkResponse({ type: RatingDto })
  unrate(@Current() user: Principal, @Param('movieId') movieId: string) {
    return this.store.write(user.id, async tx => {
      await published(tx, movieId)
      await tx.rating.updateMany({ where: { movieId, userId: user.id, deletedAt: null }, data: { deletedAt: new Date() } })
      return summary(tx, user.id, movieId)
    })
  }

  @Get('users/me/comments') @Paginated('Bình luận của tôi đang hiển thị')
  mine(@Current() user: Principal, @Query() page: OwnComments) {
    return this.store.read(async tx => {
      const where = { userId: user.id, ...readable, id: page.ids ? { in: page.ids.split(',') } : undefined }
      const items = await tx.comment.findMany({ where, ...paging(page), select: commentFields,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })
      return pageOf(items, await tx.comment.count({ where }), page)
    })
  }

  @Post('movies/:movieId/comments') @limit()
  @ApiOperation({ summary: 'Bình luận hoặc trả lời một bình luận gốc cùng phim' })
  comment(@Current() user: Principal, @Param('movieId') movieId: string, @Body() input: NewComment) {
    return this.store.write(user.id, async tx => {
      await published(tx, movieId)
      await commentsEnabled(tx)
      const parent = input.parentId ? await tx.comment.findFirst({
        where: { id: input.parentId, movieId, ...shown, parentId: null }, select: { userId: true, id: true },
      }) : null
      if (input.parentId && !parent) throw new BadRequestException()
      const result = await tx.comment.create({ data: {
        userId: user.id, movieId, parentId: parent?.id, body: input.body,
      }, select: commentFields })
      if (parent && parent.userId !== user.id) await reply(tx, movieId, result.id, parent.userId)
      return result
    })
  }

  @Patch('comments/:id') @limit()
  edit(@Current() user: Principal, @Param('id') id: string, @Body() input: EditComment) {
    return this.store.write(user.id, async tx => {
      await commentsEnabled(tx)
      return tx.comment.update({ where: { id, userId: user.id, ...readable }, data: { body: input.body }, select: commentFields })
    })
  }

  @Delete('comments/:id') @HttpCode(204)
  async remove(@Current() user: Principal, @Param('id') id: string) {
    await this.store.write(user.id, tx => tx.comment.update({
      where: { id, userId: user.id, deletedAt: null }, data: { deletedAt: new Date() }, select: { id: true },
    }))
  }

  @Post('reports') @limit(8)
  report(@Current() user: Principal, @Body() input: Report) {
    return this.store.write(user.id, async tx => {
      const data = { reporterId: user.id, type: input.type, description: input.description }
      const active = { reporterId: user.id, type: input.type, OR: [{ state: 'PENDING' as const }, { state: 'PROCESSING' as const }] }
      if (input.target === 'movie') {
        const movieId = (await published(tx, input.targetId)).id
        if (await tx.movieReport.findFirst({ where: { movieId, ...active } })) throw new ConflictException()
        return tx.movieReport.create({ data: { ...data, movieId }, select: { ...reportFields, movieId: true } })
      }
      const commentId = required(await tx.comment.findFirst({
        where: { id: input.targetId, ...readable }, select: { id: true },
      })).id
      if (await tx.commentReport.findFirst({ where: { commentId, ...active } })) throw new ConflictException()
      return tx.commentReport.create({ data: { ...data, commentId }, select: { ...reportFields, commentId: true } })
    })
  }

  @Get('users/me/reports/:id')
  async status(@Current() user: Principal, @Param('id') id: string) {
    const db = this.store.db
    const where = { id, reporterId: user.id }
    return await db.movieReport.findFirst({ where, select: { ...reportFields, movieId: true } }) ??
      required(await db.commentReport.findFirst({ where, select: { ...reportFields, commentId: true } }))
  }
}
