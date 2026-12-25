import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../common/envelope';
import { Public } from '../auth/auth.guard';
import { LivenessResponseDto, ReadinessResponseDto } from './health.dto';
import { HealthService, type Readiness } from './health.service';

@Public()
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running' })
  @ApiOkResponse({ type: LivenessResponseDto })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: PostgreSQL and Redis are reachable' })
  @ApiOkResponse({ type: ReadinessResponseDto })
  @ApiServiceUnavailableResponse({ type: ApiErrorDto })
  async ready(): Promise<Readiness> {
    const result = await this.health.readiness();
    const down = Object.entries(result).flatMap(([name, state]) => (state === 'down' ? name : []));
    if (down.length > 0) {
      throw new ServiceUnavailableException(`Unavailable dependencies: ${down.join(', ')}`);
    }
    return result;
  }
}
