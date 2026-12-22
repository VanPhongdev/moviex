import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { Current, type Principal } from '../../auth/policy.js'
import { release } from '../../activity/events.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { AdminPage, SeasonInput, EditSeason, EpisodeOrder, Page } from '../catalog.dto.js'
import { CatalogStore, checkPatch, pageOf, paging, required, visible, type Tx } from '../store.js'

async function create(tx: Tx, input: SeasonInput) {
  const parent = required(await tx.movie.findFirst({
    where: { id: input.movieId, deletedAt: null },
  }))
  if (parent.kind !== 'TV_SERIES') throw new ConflictException()
  return tx.season.create({ data: { ...input, kind: parent.kind } })
}

async function edit(tx: Tx, id: string, input: EditSeason) {
  const row = required(await tx.season.findFirst({
    where: { id, deletedAt: null, movie: { deletedAt: null } },
  }))
  if (row.kind === 'MOVIE') throw new ConflictException()
  return tx.season.update({ where: { id }, data: input })
}

async function state(tx: Tx, id: string, action: 'delete' | 'restore' | 'publish' | 'unpublish') {
  const row = required(await tx.season.findFirst({
    where: { id, movie: { deletedAt: null } },
  }))
  if (row.kind === 'MOVIE' || Boolean(row.deletedAt) !== (action === 'restore')) throw new ConflictException()
  const publish = action === 'publish'
  const updated = await tx.season.update({ where: { id }, data: {
    deletedAt: action === 'delete' ? new Date() : null,
    publishState: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? row.publishedAt ?? new Date() : null,
  } })
  if (publish && row.publishState !== 'PUBLISHED') await release(tx, row.movieId, { seasonId: row.id })
  return updated
}

@Catalog('seasons')
@Controller('movies')
class SeasonController {
  constructor(private readonly store: CatalogStore) {}

  @Get(':id/seasons') @Paginated('Danh sách công khai theo số thứ tự')
  list(@Param('id') id: string, @Query() query: Page) {
    return this.store.db.$transaction(async tx => {
      required(await tx.movie.findFirst({
        where: { id, ...visible }, select: { id: true },
      }))
      const where = { movieId: id, ...visible, kind: 'TV_SERIES' as const }
      const items = await tx.season.findMany({
        ...paging(query), where, select: { id: true, number: true, title: true }, orderBy: { number: 'asc' },
      })
      return pageOf(items, await tx.season.count({ where }), query)
    }, { isolationLevel: 'RepeatableRead' })
  }
}

@Admin('seasons')
@Controller('admin/seasons')
class AdminSeasonController {
  constructor(private readonly store: CatalogStore) {}

  @Put(':id/episodes/order')
  reorder(@Current() actor: Principal, @Param('id') id: string, @Body() input: EpisodeOrder) {
    return this.store.modify(actor, 'Season', 'reorder', id, async tx => {
      required(await tx.season.findFirst({
        where: { id, kind: 'TV_SERIES', deletedAt: null, movie: { deletedAt: null } },
      }))
      const rows = await tx.episode.findMany({
        where: { seasonId: id, id: { in: input.episodeIds }, deletedAt: null },
        orderBy: { number: 'asc' }, select: { id: true, number: true },
      })
      if (rows.length !== input.episodeIds.length) throw new BadRequestException()
      // Stage above the allowed range to avoid a transient unique collision during swaps.
      await tx.episode.updateMany({
        where: { seasonId: id, id: { in: input.episodeIds } }, data: { number: { increment: 100000 } },
      })
      const episodes = []
      for (const [index, episodeId] of input.episodeIds.entries()) {
        episodes.push(await tx.episode.update({
          where: { id: episodeId, seasonId: id }, data: { number: rows[index].number },
          select: { id: true, number: true },
        }))
      }
      return { id, episodes }
    })
  }

  @Get() @Paginated('Bao gồm bản ghi xóa mềm')
  async list(@Query() query: AdminPage) {
    const { q, filter, ids } = query
    const where: import('../../../generated/prisma/client.js').Prisma.SeasonWhereInput = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      kind: filter === 'MOVIE' || filter === 'TV_SERIES' ? filter : undefined,
      publishState: filter === 'DRAFT' || filter === 'PUBLISHED' ? filter : undefined,
      OR: q ? [{ id: { contains: q } }, { title: { contains: q } }, { movieId: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.season.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.season.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return required(await this.store.db.season.findUnique({ where: { id } }))
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: SeasonInput) {
    return this.store.write(actor, 'Season', 'create', tx => create(tx, input))
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() input: EditSeason) {
    checkPatch(input)
    return this.store.modify(actor, 'Season', 'update', id, tx => edit(tx, id, input))
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Season', 'delete', id, tx => state(tx, id, 'delete'))
  }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Season', 'restore', id, tx => state(tx, id, 'restore'))
  }

  @Post(':id/publish') @Updated()
  publish(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Season', 'publish', id, tx => state(tx, id, 'publish'))
  }

  @Post(':id/unpublish') @Updated()
  unpublish(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Season', 'unpublish', id, tx => state(tx, id, 'unpublish'))
  }
}

@Module({ controllers: [SeasonController, AdminSeasonController] })
export class SeasonModule {}
