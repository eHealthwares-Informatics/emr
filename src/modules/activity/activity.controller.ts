import { Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActivityService } from './activity.service';

@ApiTags('activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Post('run')
  @ApiOperation({
    summary:
      "Generate today's demo activity (appointments, visits, encounters, requests, EMR documents). Idempotent per day.",
  })
  run() {
    return this.activity.run();
  }
}
