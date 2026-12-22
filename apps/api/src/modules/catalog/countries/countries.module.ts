import { Body, Controller, Delete, Get, Module, Param, Patch, Post, Query } from '@nestjs/common'
import { Current, type Principal } from '../../auth/policy.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { ConflictException } from '@nestjs/common'
import { AdminPage, LabelInput, EditLabel, Search } from '../catalog.dto.js'
import { CatalogStore, checkPatch, pageOf, paging, required, type Tx } from '../store.js'

async function create(tx: Tx, input: LabelInput) {
  return tx.country.create({ data: input })
}

async function edit(tx: Tx, id: string, input: EditLabel) {
  return tx.country.update({ where: { id, deletedAt: null }, data: input })
}

async function state(tx: Tx, id: string, action: 'delete' | 'restore') {
  const item = required(await tx.country.findUnique({ where: { id }, include: {
    _count: { select: { movies: true, people: true } },
  } }))
  if (Boolean(item.deletedAt) !== (action === 'restore')) throw new ConflictException()
  if (action === 'delete' && Object.values(item._count).some(count => count > 0)) throw new ConflictException()
  return tx.country.update({ where: { id }, data: { deletedAt: action === 'delete' ? new Date() : null } })
}

@Catalog('countries')
@Controller('countries')
class CountryController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Danh sách theo tên')
  async list(@Query() query: Search) {
    const where = { deletedAt: null, name: { contains: query.q } }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.country.findMany({
        ...paging(query), where, orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, slug: true },
      }),
      db.country.count({ where }),
    ])
    return pageOf(items, total, query)
  }
}

@Admin('countries')
@Controller('admin/countries')
class AdminCountryController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Bao gồm bản ghi xóa mềm')
  async list(@Query() query: AdminPage) {
    const { q, filter, ids } = query
    const where = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      OR: q ? [{ id: { contains: q } }, { name: { contains: q } }, { slug: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.country.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.country.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return required(await this.store.db.country.findUnique({ where: { id } }))
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: LabelInput) {
    return this.store.write(actor, 'Country', 'create', tx => create(tx, input))
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() input: EditLabel) {
    checkPatch(input)
    return this.store.modify(actor, 'Country', 'update', id, tx => edit(tx, id, input))
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Country', 'delete', id, tx => state(tx, id, 'delete'))
  }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Country', 'restore', id, tx => state(tx, id, 'restore'))
  }
}

@Module({ controllers: [CountryController, AdminCountryController] })
export class CountryModule {}
