import { Injectable, Logger } from '@nestjs/common';
import { Cron, Timeout } from '@nestjs/schedule';
import { ActivityService } from './activity.service';

/**
 * Runs the EMR demo-activity generator once a day at 06:00 server time.
 * The generator itself is idempotent per calendar day (it counts today's rows
 * and only tops them up to the configured target).
 *
 * A container that is restarting/redeploying at 06:00 would otherwise skip the
 * whole day, so a one-off catch-up also runs shortly after boot. The generator
 * is idempotent, so this never duplicates today's rows.
 */
@Injectable()
export class ActivityScheduler {
  private readonly logger = new Logger(ActivityScheduler.name);

  constructor(private readonly activity: ActivityService) {}

  @Cron('0 6 * * *')
  async runDaily(): Promise<void> {
    await this.runPass('daily');
  }

  @Timeout(90_000)
  async runCatchUpAfterBoot(): Promise<void> {
    await this.runPass('boot catch-up');
  }

  private async runPass(trigger: string): Promise<void> {
    try {
      const result = await this.activity.run();
      if (result.skipped) {
        this.logger.log(`EMR ${trigger} activity skipped: ${result.reason}`);
        return;
      }
      if (result.error) {
        this.logger.warn(
          `EMR ${trigger} activity finished with an error: ${result.error}`,
        );
      }
    } catch (error) {
      // A failed pass must never crash the process; the next run retries.
      this.logger.warn(`EMR ${trigger} activity pass failed: ${error}`);
    }
  }
}
