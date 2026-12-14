import { Module } from '@nestjs/common'
import { PrismaModule } from '../../database/prisma.module.js'
import { MoviesModule } from '../catalog/movies/movies.module.js'
import { ActivityStore } from './activity.store.js'
import { FeedbackController, PublicFeedback } from './feedback.controller.js'
import { LibraryController } from './library.controller.js'
import { InboxController } from './notifications.js'

@Module({
  imports: [PrismaModule, MoviesModule],
  controllers: [LibraryController, FeedbackController, PublicFeedback, InboxController],
  providers: [ActivityStore],
})
export class ActivityModule {}
