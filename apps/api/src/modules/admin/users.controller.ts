import { Body, ConflictException, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEnum, IsOptional } from 'class-validator'
import { AccountState, Role } from '../../generated/prisma/client.js'
import { Current, type Principal } from '../auth/policy.js'
import { Admin, Paginated, Updated } from '../catalog/http.js'
import { Search } from '../catalog/catalog.dto.js'
import { pageOf, paging, required } from '../catalog/store.js'
import { active, AdminStore, newest } from './store.js'
import { audit } from '../../common/audit.js'

class Accounts extends Search {
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role
  @ApiPropertyOptional({ enum: AccountState }) @IsOptional() @IsEnum(AccountState) status?: AccountState
}
class State {
  @ApiProperty({ enum: AccountState, example: 'LOCKED' }) @IsEnum(AccountState) state!: AccountState
}
class Permission {
  @ApiProperty({ enum: Role, example: 'ADMIN' }) @IsEnum(Role) role!: Role
}
const select = { id: true, email: true, displayName: true, role: true, state: true,
  verifiedAt: true, lockedAt: true, createdAt: true, updatedAt: true }

@Admin('users')
@Controller('admin/users')
export class AccountsController {
  constructor(private readonly store: AdminStore) {}

  @Get() @Paginated('Tài khoản theo tên hoặc email')
  async list(@Query() query: Accounts) {
    const { q, status, role } = query
    const where = { deletedAt: null, state: status, role,
      OR: q ? [{ displayName: { contains: q } }, { email: { contains: q } }] : undefined }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.user.findMany({ where, select, ...paging(query), orderBy: newest }), db.user.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return required(await this.store.db.user.findFirst({ where: { id, deletedAt: null }, select }))
  }

  @Patch(':id/state')
  state(@Current() actor: Principal, @Param('id') id: string, @Body() data: State) {
    return this.change(actor, id, data)
  }

  @Patch(':id/role')
  role(@Current() actor: Principal, @Param('id') id: string, @Body() data: Permission) {
    return this.change(actor, id, data)
  }

  @Post(':id/revoke') @Updated()
  revoke(@Current() actor: Principal, @Param('id') id: string) {
    return this.change(actor, id, {})
  }

  private change(actor: Principal, id: string, data: Partial<State & Permission>) {
    return this.store.write(actor, async tx => {
      const before = required(await tx.user.findFirst({ where: { id, deletedAt: null }, select }))
      if (data.state && (before.state === data.state ||
        (before.state === 'DEACTIVATED' && data.state !== 'ACTIVE'))) throw new ConflictException()
      if (data.role && (before.role === data.role || !before.verifiedAt || before.state !== 'ACTIVE')) {
        throw new ConflictException()
      }
      const after = data.state || data.role ? await tx.user.update({ where: { id }, select,
        data: { ...data, lockedAt: data.state === 'LOCKED' ? new Date() : null } }) : before
      if (!await tx.user.count({ where: { ...active, role: 'ADMIN' } })) throw new ConflictException()
      const { count: revoked } = await tx.refreshSession.updateMany({
        where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() },
      })
      const action = data.state ? 'state' : data.role ? 'role' : 'revoke'
      await audit(tx, actor.id, 'user.' + action, 'User', id, before, { ...after, revoked })
      return { ...after, revoked }
    }, true)
  }
}
