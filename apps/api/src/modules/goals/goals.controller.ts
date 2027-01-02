import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { createGoalSchema, type Goal, goalSchema, updateGoalSchema } from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { GoalsService } from './goals.service';

class GoalParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class CreateGoalDto extends createZodDto(createGoalSchema) {}
class UpdateGoalDto extends createZodDto(updateGoalSchema) {}
class GoalResponseDto extends createZodDto(envelope(goalSchema)) {}
class GoalsResponseDto extends createZodDto(envelope(z.array(goalSchema))) {}

@ApiTags('Goals')
@ApiCookieAuth()
@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get()
  @ApiOperation({ summary: 'List your weekly goals with current-week progress' })
  @ApiOkResponse({ type: GoalsResponseDto })
  list(@Auth() { userId }: AuthContext): Promise<Goal[]> {
    return this.goals.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a weekly goal for an additive metric' })
  @ApiCreatedResponse({ type: GoalResponseDto })
  create(@Auth() { userId }: AuthContext, @Body() body: CreateGoalDto): Promise<Goal> {
    return this.goals.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a weekly goal target' })
  @ApiOkResponse({ type: GoalResponseDto })
  update(
    @Auth() { userId }: AuthContext,
    @Param() { id }: GoalParamDto,
    @Body() body: UpdateGoalDto,
  ): Promise<Goal> {
    return this.goals.update(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a weekly goal' })
  async remove(@Auth() { userId }: AuthContext, @Param() { id }: GoalParamDto): Promise<null> {
    await this.goals.remove(userId, id);
    return null;
  }
}
