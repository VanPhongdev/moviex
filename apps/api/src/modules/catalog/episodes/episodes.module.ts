import { demoEpisodes } from '../../media/demo.js'
import { Prisma } from '../../../generated/prisma/client.js'
import { Body, Controller, Delete, Get, Module, Param, Patch, Post, Query } from '@nestjs/common'
import { Current, type Principal } from '../../auth/policy.js'
import { release } from '../../activity/events.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { ConflictException } from '@nestjs/common'
import { AdminPage, EpisodeInput, EditEpisode, Page } from '../catalog.dto.js'
import { CatalogStore, checkPatch, date, pageOf, paging, required, visible, type Tx } from '../store.js'
import { checkAsset } from '../media.js'
import { episodeInfo, episodeSelect } from '../movies/public.service.js'

async function create(tx: Tx, input: EpisodeInput) {
  const parent = required(await tx.season.findFirst({
    where: { id: input.seasonId, deletedAt: null, movie: { deletedAt: null } },
  }))
  if (parent.kind !== 'TV_SERIES') throw new ConflictException()
  await checkAsset(tx, input.thumbnailId, 'THUMBNAIL')
  return tx.episode.create({ data: { ...input, kind: parent.kind, airDate: date(input.airDate) } })
}

async function edit(tx: Tx, id: string, input: EditEpisode) {
  const row = required(await tx.episode.findFirst({
    where: { id, deletedAt: null, season: { deletedAt: null, movie: { deletedAt: null } } },
  }))
  if (row.kind === 'MOVIE' && (input.number !== undefined || input.durationSeconds !== undefined || input.title !== undefined)) throw new ConflictException()
  if (input.durationSeconds !== undefined && await tx.videoSource.count({ where: { episodeId: id, state: 'READY', deletedAt: null } })) {
    throw new ConflictException()
  }
  await checkAsset(tx, input.thumbnailId, 'THUMBNAIL')
  return tx.episode.update({ where: { id }, data: { ...input, airDate: date(input.airDate) } })
}

async function state(tx: Tx, id: string, action: 'delete' | 'restore' | 'publish' | 'unpublish') {
  const row = required(await tx.episode.findFirst({
    where: { id, season: { deletedAt: null, movie: { deletedAt: null } } }, include: { season: true },
  }))
  if ((row.kind === 'MOVIE' && ['delete', 'restore'].includes(action)) || Boolean(row.deletedAt) !== (action === 'restore')) throw new ConflictException()
  const publish = action === 'publish'
  if (publish && !await tx.videoSource.findFirst({ where: {
    episodeId: id, deletedAt: null, state: 'READY', type: { in: ['MP4', 'HLS_MASTER'] },
    asset: { kind: 'VIDEO', isPublic: false, deletedAt: null, state: 'READY' },
  } })) throw new ConflictException()
  if (row.kind === 'MOVIE') await tx.season.update({ where: { id: row.seasonId }, data: {
    publishState: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? new Date() : null,
  } })
  const updated = await tx.episode.update({ where: { id }, data: {
    deletedAt: action === 'delete' ? new Date() : null,
    publishState: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? row.publishedAt ?? new Date() : null,
  } })
  if (publish && row.publishState !== 'PUBLISHED') await release(tx, row.season.movieId, { episodeId: row.id })
  return updated
}

@Catalog('episodes')
@Controller('seasons')
class EpisodeController {
  constructor(private readonly store: CatalogStore) {}

  @Get(':id/episodes') @Paginated('Danh sách công khai theo số thứ tự')
  list(@Param('id') id: string, @Query() query: Page) {
    return this.store.db.$transaction(async tx => {
      const parent = required(await tx.season.findFirst({
        where: { id, ...visible, movie: visible }, select: { movieId: true },
      }))
      const where = { seasonId: id, ...visible, kind: 'TV_SERIES' as const }
      const items = await tx.episode.findMany({
        ...paging(query), where, select: episodeSelect, orderBy: { number: 'asc' },
      })
      const permitted = new Set((await demoEpisodes(tx, [parent.movieId])).map(e => e.id))
      const rows = items.map(e => ({ ...episodeInfo(e), demoPlayable: permitted.has(e.id) }))
      return pageOf(rows, await tx.episode.count({ where }), query)
    }, { isolationLevel: 'RepeatableRead' })
  }
}

@Admin('episodes')
@Controller('admin/episodes')
class AdminEpisodeController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Bao gồm bản ghi xóa mềm')
  async list(@Query() query: AdminPage) {
    const { q, filter, ids } = query
    const where: import('../../../generated/prisma/client.js').Prisma.EpisodeWhereInput = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      kind: filter === 'MOVIE' || filter === 'TV_SERIES' ? filter : undefined,
      publishState: filter === 'DRAFT' || filter === 'PUBLISHED' ? filter : undefined,
      OR: q ? [{ id: { contains: q } }, { title: { contains: q } }, { seasonId: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.episode.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.episode.count({ where }),
    ])
    const previous = items.length ? await db.$queryRaw<{ id: string, previousId: string | null }[]>`SELECT e.id, (SELECT p.id FROM Episode p WHERE p.seasonId=e.seasonId AND p.deletedAt IS NULL
        AND p.number < e.number ORDER BY p.number DESC LIMIT 1) AS previousId
        FROM Episode e WHERE e.id IN (${Prisma.join(items.map(item => item.id))})` : []
    const lookup = new Map(previous.map(item => [item.id, item.previousId]))
    return pageOf(items.map(item => ({ ...item, previousId: lookup.get(item.id) })), total, query)
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return required(await this.store.db.episode.findUnique({ where: { id } }))
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: EpisodeInput) {
    return this.store.write(actor, 'Episode', 'create', tx => create(tx, input))
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() input: EditEpisode) {
    checkPatch(input)
    return this.store.modify(actor, 'Episode', 'update', id, tx => edit(tx, id, input))
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Episode', 'delete', id, tx => state(tx, id, 'delete'))
  }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Episode', 'restore', id, tx => state(tx, id, 'restore'))
  }

  @Post(':id/publish') @Updated()
  publish(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Episode', 'publish', id, tx => state(tx, id, 'publish'))
  }

  @Post(':id/unpublish') @Updated()
  unpublish(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Episode', 'unpublish', id, tx => state(tx, id, 'unpublish'))
  }
}

@Module({ controllers: [EpisodeController, AdminEpisodeController] })
export class EpisodeModule {}
