import { Body, Controller, Delete, Get, Module, Param, Patch, Post, Query } from '@nestjs/common'
import { Current, type Principal } from '../../auth/policy.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { BadRequestException, ConflictException } from '@nestjs/common'
import { AdminPage, BannerInput, EditBanner, Page } from '../catalog.dto.js'
import { CatalogStore, checkPatch, date, pageOf, paging, required, visible, type Tx } from '../store.js'
import { artwork, checkAsset, publicId } from '../media.js'

async function validate(tx: Tx, input: EditBanner, old?: { movieId: string, activeFrom: Date, activeTo: Date | null }) {
  const movieId = input.movieId ?? old?.movieId
  if (!movieId || !await tx.movie.findFirst({ where: { id: movieId, ...visible } })) throw new BadRequestException()
  const activeFrom = date(input.activeFrom) ?? old?.activeFrom
  const activeTo = input.activeTo === undefined ? old?.activeTo : date(input.activeTo)
  if (!activeFrom || (activeTo && activeTo <= activeFrom)) throw new BadRequestException()
  await checkAsset(tx, input.assetId, 'BANNER')
  return { activeFrom, activeTo }
}

async function create(tx: Tx, input: BannerInput) {
  return tx.banner.create({ data: { ...input, ...await validate(tx, input) } })
}

async function edit(tx: Tx, id: string, input: EditBanner) {
  const old = required(await tx.banner.findFirst({ where: { id, deletedAt: null } }))
  return tx.banner.update({ where: { id }, data: { ...input, ...await validate(tx, input, old) } })
}

async function state(tx: Tx, id: string, action: 'delete' | 'restore') {
  const item = required(await tx.banner.findUnique({ where: { id } }))
  if (Boolean(item.deletedAt) !== (action === 'restore')) throw new ConflictException()
  if (action === 'restore') await validate(tx, { assetId: item.assetId }, item)
  return tx.banner.update({ where: { id }, data: { deletedAt: action === 'delete' ? new Date() : null, enabled: false } })
}

@Catalog('banners')
@Controller('banners')
class BannerController {
  constructor(private readonly store: CatalogStore) {}

  @Get('active') @Paginated('Banner đang bật trong khoảng [activeFrom, activeTo)')
  async active(@Query() query: Page) {
    const now = new Date()
    const where = {
      enabled: true, deletedAt: null, movie: visible, activeFrom: { lte: now },
      OR: [{ activeTo: null }, { activeTo: { gt: now } }],
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.banner.findMany({
        ...paging(query), where, orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: {
          id: true, title: true, description: true, position: true, asset: artwork,
          movie: { select: { id: true, slug: true, title: true } },
        },
      }),
      db.banner.count({ where }),
    ])
    return pageOf(items.map(({ asset, ...item }) => ({ ...item, assetId: publicId(asset, 'BANNER') })), total, query)
  }
}

@Admin('banners')
@Controller('admin/banners')
class AdminBannerController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Bao gồm bản ghi xóa mềm')
  async list(@Query() query: AdminPage) {
    const { q, filter, ids } = query
    const where = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      enabled: filter === 'disabled' ? false : filter === 'active' ? true : undefined,
      OR: q ? [{ id: { contains: q } }, { title: { contains: q } }, { movieId: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.banner.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.banner.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return required(await this.store.db.banner.findUnique({ where: { id } }))
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: BannerInput) {
    return this.store.write(actor, 'Banner', 'create', tx => create(tx, input))
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() input: EditBanner) {
    checkPatch(input)
    return this.store.modify(actor, 'Banner', 'update', id, tx => edit(tx, id, input))
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Banner', 'delete', id, tx => state(tx, id, 'delete'))
  }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Banner', 'restore', id, tx => state(tx, id, 'restore'))
  }
}

@Module({ controllers: [BannerController, AdminBannerController] })
export class BannerModule {}
