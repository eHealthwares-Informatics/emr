import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ActivityService } from './activity.service';

/**
 * Runs the EMR demo-activity generator once a day at 06:00 server time.
 * The generator itself is idempotent per calendar day (it counts today's rows
 * and only tops them up to the configured target).
 */
@Injectable()
export class ActivityScheduler {
  private readonly logger = new Logger(ActivityScheduler.name);

  constructor(private readonly activity: ActivityService) {}

  @Cron('0 6 * * *')
  async runDaily(): Promise<void> {
    try {
      const result = await this.activity.run();
      if (result.error) {
        this.logger.warn(`EMR daily activity finished with an error: ${result.error}`);
      }
    } catch (error) {
      // A failed pass must never crash the process; the next run retries.
      this.logger.warn(`EMR daily activity pass failed: ${error}`);
    }
  }
}
