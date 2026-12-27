import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { startDemoSchema } from '@liiv/shared';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { RateLimit } from '../../common/rate-limit.guard';
import { Public } from '../auth/auth.guard';
import { SessionService } from '../auth/session.service';
import { DemoService } from './demo.service';

class StartDemoDto extends createZodDto(startDemoSchema) {}

@ApiTags('Demo')
@Public()
@Controller('demo')
export class DemoController {
  constructor(
    private readonly demo: DemoService,
    private readonly sessions: SessionService,
  ) {}

  @Post()
  @RateLimit('demo', 10, 60 * 60)
  @ApiOperation({ summary: 'Open a private workspace with simulated data for 24 hours' })
  async start(
    @Body() body: StartDemoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<null> {
    await this.sessions.start(req, res, await this.demo.create(body.timezone));
    return null;
  }
}
