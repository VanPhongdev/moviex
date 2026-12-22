import { Body, Controller, Delete, Get, Module, Param, Patch, Post, Query } from '@nestjs/common'
import { Current, type Principal } from '../../auth/policy.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { BadRequestException, ConflictException } from '@nestjs/common'
import { AdminPage, PersonInput, EditPerson, Search } from '../catalog.dto.js'
import { CatalogStore, checkPatch, date, pageOf, paging, required, type Tx } from '../store.js'
import { artwork, checkAsset, publicId } from '../media.js'

async function personData(tx: Tx, input: EditPerson) {
  if (input.nationalityId && !await tx.country.findFirst({ where: { id: input.nationalityId, deletedAt: null } })) {
    throw new BadRequestException()
  }
  const birthDate = date(input.birthDate)
  if (birthDate && birthDate > new Date()) throw new BadRequestException()
  await checkAsset(tx, input.imageId, 'PORTRAIT')
  return { ...input, birthDate }
}

async function create(tx: Tx, input: PersonInput) {
  return tx.person.create({ data: { ...await personData(tx, input), name: input.name } })
}

async function edit(tx: Tx, id: string, input: EditPerson) {
  return tx.person.update({ where: { id, deletedAt: null }, data: await personData(tx, input) })
}

async function state(tx: Tx, id: string, action: 'delete' | 'restore') {
  const item = required(await tx.person.findUnique({ where: { id }, include: {
    _count: { select: { credits: true } },
  } }))
  if (Boolean(item.deletedAt) !== (action === 'restore')) throw new ConflictException()
  if (action === 'delete' && Object.values(item._count).some(count => count > 0)) throw new ConflictException()
  if (action === 'restore') await personData(tx, { nationalityId: item.nationalityId, imageId: item.imageId })
  return tx.person.update({ where: { id }, data: { deletedAt: action === 'delete' ? new Date() : null } })
}

@Catalog('people')
@Controller('people')
class PersonController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Danh sách theo tên')
  async list(@Query() query: Search) {
    const where = { deletedAt: null, name: { contains: query.q } }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.person.findMany({
        ...paging(query), where, orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, bio: true, birthDate: true, nationalityId: true, image: artwork },
      }),
      db.person.count({ where }),
    ])
    return pageOf(items.map(({ image, birthDate, ...person }) => ({
      ...person, birthDate: birthDate?.toISOString().slice(0, 10) ?? null, imageId: publicId(image, 'PORTRAIT'),
    })), total, query)
  }
}

@Admin('people')
@Controller('admin/people')
class AdminPersonController {
  constructor(private readonly store: CatalogStore) {}

  @Get() @Paginated('Bao gồm bản ghi xóa mềm')
  async list(@Query() query: AdminPage) {
    const { q, filter, ids } = query
    const where = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      OR: q ? [{ id: { contains: q } }, { name: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.person.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.person.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return required(await this.store.db.person.findUnique({
      where: { id },
      include: { credits: {
        select: { role: true, characterName: true, movie: { select: { id: true, title: true } } },
        orderBy: [{ movieId: 'asc' }, { position: 'asc' }],
      } },
    }))
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: PersonInput) {
    return this.store.write(actor, 'Person', 'create', tx => create(tx, input))
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() input: EditPerson) {
    checkPatch(input)
    return this.store.modify(actor, 'Person', 'update', id, tx => edit(tx, id, input))
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Person', 'delete', id, tx => state(tx, id, 'delete'))
  }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) {
    return this.store.modify(actor, 'Person', 'restore', id, tx => state(tx, id, 'restore'))
  }
}

@Module({ controllers: [PersonController, AdminPersonController] })
export class PersonModule {}
