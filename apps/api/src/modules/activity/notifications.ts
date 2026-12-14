import { Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiOperation } from '@nestjs/swagger'
import type { Prisma } from '../../generated/prisma/client.js'
import { Current, type Principal } from '../auth/policy.js'
import { Page } from '../catalog/catalog.dto.js'
import { Paginated } from '../catalog/http.js'
import { pageOf, paging, required, visible } from '../catalog/store.js'
import { member } from './activity.dto.js'
import { ActivityStore } from './activity.store.js'

function inbox(userId: string): Prisma.UserNotificationWhereInput {
  return { userId, deletedAt: null, state: 'DELIVERED',
    notification: { state: 'SENT', OR: [{ movieId: null }, { movie: visible }] } }
}

@member()
@Controller('users/me/notifications')
export class InboxController {
  constructor(private readonly store: ActivityStore) {}

  @Get() @Paginated('Thông báo đã giao cho tài khoản hiện tại')
  list(@Current() user: Principal, @Query() page: Page) {
    const where = inbox(user.id)
    return this.store.read(async tx => {
      const rows = await tx.userNotification.findMany({
        ...paging(page), where, orderBy: [{ deliveredAt: 'desc' }, { notificationId: 'desc' }],
        select: { deliveredAt: true, readAt: true, notification: { select: {
          id: true, type: true, title: true, body: true, movie: { select: { id: true, slug: true } },
        } } },
      })
      return pageOf(rows.map(({ notification, ...dates }) => ({ ...notification, ...dates })),
        await tx.userNotification.count({ where }), page)
    })
  }

  @Get('unread-count')
  async unread(@Current() user: Principal) {
    return { unread: await this.store.db.userNotification.count({ where: { ...inbox(user.id), readAt: null } }) }
  }

  @Post('read-all') @HttpCode(200)
  all(@Current() user: Principal) {
    return this.store.db.userNotification.updateMany({ where: { ...inbox(user.id), readAt: null }, data: { readAt: new Date() } })
  }

  @Patch(':id/read') @ApiOperation({ summary: 'Đánh dấu đã đọc, giữ thời điểm đọc đầu tiên' })
  read(@Current() user: Principal, @Param('id') notificationId: string) {
    return this.store.write(user.id, async tx => {
      const where = { ...inbox(user.id), notificationId }
      await tx.userNotification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } })
      return required(await tx.userNotification.findFirst({ where, select: { notificationId: true, readAt: true } }))
    })
  }

  @Delete(':id') @HttpCode(204)
  async remove(@Current() user: Principal, @Param('id') notificationId: string) {
    await this.store.db.userNotification.updateMany({
      where: { userId: user.id, notificationId, deletedAt: null }, data: { deletedAt: new Date() },
    })
  }
}
