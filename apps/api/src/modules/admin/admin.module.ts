import { Module } from '@nestjs/common'
import { PrismaModule } from '../../database/prisma.module.js'
import { AccountsController } from './users.controller.js'
import { CommentAdmin, RatingAdmin, ReportAdmin } from './moderation.controller.js'
import { AuditController, Dashboard } from './dashboard.js'
import { NoticeAdmin, Delivery } from './notifications.js'
import { AdminSettings, PublicSettings } from './settings.controller.js'
import { AdminStore } from './store.js'

@Module({
  imports: [PrismaModule],
  controllers: [AccountsController, CommentAdmin, RatingAdmin, ReportAdmin, NoticeAdmin,
    AdminSettings, PublicSettings, Dashboard, AuditController],
  providers: [AdminStore, Delivery],
})
export class AdminModule {}
