import { Module } from '@nestjs/common';
import { ActivityController } from './activity.controller';
import { ActivityScheduler } from './activity.scheduler';
import { ActivityService } from './activity.service';

@Module({
  controllers: [ActivityController],
  providers: [ActivityService, ActivityScheduler],
  exports: [ActivityService],
})
export class ActivityModule {}
