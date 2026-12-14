import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpException, Injectable, Logger,
  OnModuleDestroy, OnModuleInit, Param, Patch, Post, Query,
} from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsDateString, IsEnum, IsOptional, Length, Matches, ValidateIf } from 'class-validator'
import { NoticeState } from '../../generated/prisma/client.js'
import { Current, type Principal } from '../auth/policy.js'
import { Admin, Paginated, Updated } from '../catalog/http.js'
import { Page } from '../catalog/catalog.dto.js'
import { checkPatch, pageOf, paging, required, type Tx } from '../catalog/store.js'
import { active, AdminStore, newest } from './store.js'
import { audit } from '../../common/audit.js'

class Draft {
  @ApiProperty({ example: 'Lịch chiếu' }) @Length(1, 150) @Matches(/^(?=.*\S)[^<>]+$/u) title!: string
  @ApiProperty({ example: 'Đã có tập mới.' }) @Length(1, 3000) @Matches(/^(?=[\s\S]*\S)[^<>]+$/u) body!: string
}
class Create extends Draft {
  @ApiProperty({ example: 'release-2026-12-14' }) @Matches(/^[a-zA-Z0-9_-]{8,100}$/) key!: string
  @ApiPropertyOptional({ type: [String], description: 'Bỏ qua để gửi tất cả' })
  @ValidateIf((_, v) => v !== undefined) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ArrayUnique()
  @Matches(/^[a-zA-Z0-9_-]{1,36}$/, { each: true }) userIds?: string[]
}
class Edit extends PartialType(Draft, { skipNullProperties: false }) {}
class Schedule {
  @ApiProperty({ format: 'date-time', example: '2030-01-01T00:00:00Z' })
  @IsDateString({ strict: true }) @Matches(/T.*Z$/) scheduledAt!: string
}
class Notices extends Page {
  @ApiPropertyOptional({ enum: NoticeState }) @IsOptional() @IsEnum(NoticeState) state?: NoticeState
}
const select = { id: true, audience: true, state: true, title: true, body: true, authorId: true,
  attempts: true, createdAt: true, updatedAt: true, scheduledAt: true, sentAt: true }
const broadcast = { type: 'BROADCAST' } as const

async function current(tx: Tx, id: string) {
  return required(await tx.notification.findFirst({ where: { ...broadcast, id }, select }))
}

@Injectable()
export class Delivery implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  private running?: Promise<void>
  private readonly log = new Logger(Delivery.name)
  constructor(private readonly store: AdminStore) {}

  onModuleInit() {
    if (process.env.NODE_ENV !== 'test') this.start()
  }
  start() {
    this.timer ??= setInterval(() => {
      this.running ??= this.tick().catch(() => this.log.error('Không đọc được hàng đợi thông báo'))
        .finally(() => { this.running = undefined })
    }, 2000)
  }
  async onModuleDestroy() {
    clearInterval(this.timer)
    await this.running
  }
  async tick() {
    const rows = await this.store.db.notification.findMany({
      where: { ...broadcast, state: 'SCHEDULED', scheduledAt: { lte: new Date() } },
      orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }], take: 20, select: { id: true },
    })
    for (const { id } of rows) {
      try { await this.send(null, id, 'SCHEDULED') }
      catch (error) {
        if (!(error instanceof ConflictException)) this.log.error('Chưa hoàn tất lượt gửi thông báo')
      }
    }
  }

  async send(actor: Principal | null, id: string, expected: 'DRAFT' | 'FAILED' | 'SCHEDULED') {
    try {
      return await this.store.write(actor, async tx => {
        const claim = await tx.notification.updateMany({
          where: { ...broadcast, id, state: expected, scheduledAt: expected === 'SCHEDULED' ? { lte: new Date() } : undefined },
          data: { state: 'SENDING', attempts: { increment: 1 } },
        })
        if (!claim.count) throw new ConflictException()
        const row = await current(tx, id)
        const now = new Date()
        if (row.audience === 'ALL') {
          await tx.$executeRaw`INSERT INTO UserNotification (notificationId,userId,state,deliveredAt)
            SELECT ${id},u.id,'DELIVERED',${now} FROM User u LEFT JOIN NotificationPreference p ON p.userId=u.id
            WHERE u.state='ACTIVE' AND u.lockedAt IS NULL AND u.deletedAt IS NULL AND u.verifiedAt IS NOT NULL
            AND COALESCE(p.broadcasts,1)=1`
        } else {
          await tx.userNotification.updateMany({ where: { notificationId: id,
            user: { ...active, OR: [{ preferences: null }, { preferences: { broadcasts: true } }] } },
            data: { state: 'DELIVERED', deliveredAt: now } })
          await tx.userNotification.updateMany({ where: { notificationId: id, state: 'PENDING' }, data: { state: 'FAILED' } })
        }
        const delivered = await tx.userNotification.count({ where: { notificationId: id, state: 'DELIVERED' } })
        const after = await tx.notification.update({ where: { id }, select,
          data: delivered ? { state: 'SENT', sentAt: now } : { state: 'FAILED' } })
        await audit(tx, actor?.id ?? null, expected === 'FAILED' ? 'notice.retry' : 'notice.send', 'Notification', id,
          { state: expected }, { ...after, delivered, reason: delivered ? undefined : 'NO_RECIPIENTS' }, delivered ? 'SUCCESS' : 'FAILED')
        return { ...after, delivered }
      })
    } catch (error) {
      if (error instanceof HttpException) throw error
      // The delivery transaction rolled back. Never replace a concurrent successful send.
      return this.store.write(actor, async tx => {
        const failed = await tx.notification.updateMany({ where: { ...broadcast, id, state: expected },
          data: { state: 'FAILED', attempts: { increment: 1 } } })
        if (!failed.count) throw new ConflictException()
        const after = await current(tx, id)
        await audit(tx, actor?.id ?? null, 'notice.send', 'Notification', id,
          { state: expected }, { ...after, reason: 'DELIVERY_ERROR' }, 'FAILED')
        return { ...after, delivered: 0 }
      })
    }
  }
}

@Admin('notifications')
@Controller('admin/notifications')
export class NoticeAdmin {
  constructor(private readonly store: AdminStore, private readonly delivery: Delivery) {}

  @Get() @Paginated('Thông báo quản trị, gồm lịch sử và số người được chọn')
  async list(@Query() query: Notices) {
    const where = { ...broadcast, state: query.state }
    const db = this.store.db
    const [items, total] = await db.$transaction([
      db.notification.findMany({ where, ...paging(query), orderBy: newest, select: { ...select, _count: true } }),
      db.notification.count({ where }),
    ])
    return pageOf(items, total, query)
  }

  @Get(':id')
  detail(@Param('id') id: string) { return current(this.store.db, id) }

  @Get(':id/deliveries') @Paginated('Trạng thái giao trong ứng dụng')
  async history(@Param('id') id: string, @Query() page: Page) {
    const db = this.store.db
    await current(db, id)
    const where = { notificationId: id }
    const [items, total] = await db.$transaction([
      db.userNotification.findMany({ where, ...paging(page), orderBy: { userId: 'asc' },
        select: { userId: true, state: true, deliveredAt: true } }), db.userNotification.count({ where }),
    ])
    return pageOf(items, total, page)
  }

  @Post()
  create(@Current() actor: Principal, @Body() input: Create) {
    const { userIds, key, title, body } = input
    return this.store.write(actor, async tx => {
      if (userIds && await tx.user.count({ where: { id: { in: userIds }, deletedAt: null } }) !== userIds.length) {
        throw new BadRequestException()
      }
      const row = await tx.notification.create({ select, data: {
        ...broadcast, title, body, idempotencyKey: 'broadcast:' + key, authorId: actor.id,
        audience: userIds ? 'SELECTED' : 'ALL',
        deliveries: userIds ? { createMany: { data: userIds.map(userId => ({ userId })) } } : undefined,
      } })
      await audit(tx, actor.id, 'notice.create', 'Notification', row.id, null, row)
      return row
    })
  }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() data: Edit) {
    checkPatch(data)
    return this.change(actor, id, data)
  }

  @Post(':id/schedule') @Updated()
  schedule(@Current() actor: Principal, @Param('id') id: string, @Body() data: Schedule) {
    const at = new Date(data.scheduledAt)
    if (!(at.getTime() > Date.now())) throw new BadRequestException()
    return this.change(actor, id, { state: 'SCHEDULED', scheduledAt: at })
  }

  @Post(':id/cancel') @Updated()
  cancel(@Current() actor: Principal, @Param('id') id: string) {
    return this.change(actor, id, { state: 'CANCELLED' })
  }

  @Post(':id/send') @Updated()
  send(@Current() actor: Principal, @Param('id') id: string) { return this.delivery.send(actor, id, 'DRAFT') }

  @Post(':id/retry') @Updated()
  retry(@Current() actor: Principal, @Param('id') id: string) { return this.delivery.send(actor, id, 'FAILED') }

  private change(actor: Principal, id: string, data: Edit & { state?: 'SCHEDULED' | 'CANCELLED', scheduledAt?: Date }) {
    return this.store.write(actor, async tx => {
      const before = await current(tx, id)
      const cancel = data.state === 'CANCELLED'
      if (before.state !== 'DRAFT' && !(cancel && ['SCHEDULED','FAILED'].includes(before.state))) throw new ConflictException()
      const after = await tx.notification.update({ where: { id }, data, select })
      await audit(tx, actor.id, cancel ? 'notice.cancel' : data.state ? 'notice.schedule' : 'notice.edit',
        'Notification', id, before, after)
      return after
    })
  }
}
