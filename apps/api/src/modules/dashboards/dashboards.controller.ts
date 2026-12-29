import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  createDashboardSchema,
  type Dashboard,
  dashboardSchema,
  saveDashboardSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { DashboardsService } from './dashboards.service';

class DashboardParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class CreateDashboardDto extends createZodDto(createDashboardSchema) {}
class SaveDashboardDto extends createZodDto(saveDashboardSchema) {}
class DashboardResponseDto extends createZodDto(envelope(dashboardSchema)) {}
class DashboardsResponseDto extends createZodDto(envelope(z.array(dashboardSchema))) {}

@ApiTags('Dashboards')
@ApiCookieAuth()
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get()
  @ApiOperation({ summary: 'Your dashboards' })
  @ApiOkResponse({ type: DashboardsResponseDto })
  list(@Auth() { userId }: AuthContext): Promise<Dashboard[]> {
    return this.dashboards.list(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One dashboard' })
  @ApiOkResponse({ type: DashboardResponseDto })
  get(@Auth() { userId }: AuthContext, @Param() { id }: DashboardParamDto): Promise<Dashboard> {
    return this.dashboards.get(userId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create an empty dashboard' })
  @ApiCreatedResponse({ type: DashboardResponseDto })
  create(@Auth() { userId }: AuthContext, @Body() { name }: CreateDashboardDto) {
    return this.dashboards.create(userId, name);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Replace the name and widgets' })
  @ApiOkResponse({ type: DashboardResponseDto })
  save(
    @Auth() { userId }: AuthContext,
    @Param() { id }: DashboardParamDto,
    @Body() body: SaveDashboardDto,
  ): Promise<Dashboard> {
    return this.dashboards.save(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a dashboard. Records are not affected' })
  async remove(@Auth() { userId }: AuthContext, @Param() { id }: DashboardParamDto): Promise<null> {
    await this.dashboards.remove(userId, id);
    return null;
  }
}
