import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Answer,
  answerSchema,
  askSchema,
  dateRangeSchema,
  type Insights,
  type InsightSettings,
  insightSettingsSchema,
  insightsSchema,
  type Report,
  reportSchema,
  updateInsightSettingsSchema,
} from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { InsightsService } from './insights.service';

class InsightsQueryDto extends createZodDto(dateRangeSchema) {}
class AskDto extends createZodDto(askSchema) {}
class UpdateInsightSettingsDto extends createZodDto(updateInsightSettingsSchema) {}
class InsightsResponseDto extends createZodDto(envelope(insightsSchema)) {}
class AnswerResponseDto extends createZodDto(envelope(answerSchema)) {}
class AnswersResponseDto extends createZodDto(envelope(z.array(answerSchema))) {}
class ReportResponseDto extends createZodDto(envelope(reportSchema)) {}
class ReportsResponseDto extends createZodDto(envelope(z.array(reportSchema))) {}
class InsightSettingsResponseDto extends createZodDto(envelope(insightSettingsSchema)) {}

@ApiTags('Insights')
@ApiCookieAuth()
@Controller('insights')
export class InsightsController {
  constructor(private readonly service: InsightsService) {}

  @Get()
  @ApiOperation({ summary: 'Changes, patterns and links in a period' })
  @ApiOkResponse({ type: InsightsResponseDto })
  get(@Auth() { userId }: AuthContext, @Query() range: InsightsQueryDto): Promise<Insights> {
    return this.service.insights(userId, range);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Whether a local model exists and may be used' })
  @ApiOkResponse({ type: InsightSettingsResponseDto })
  settings(@Auth() { userId }: AuthContext): Promise<InsightSettings> {
    return this.service.settings(userId);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Allow or stop the use of the local model' })
  @ApiOkResponse({ type: InsightSettingsResponseDto })
  update(
    @Auth() { userId }: AuthContext,
    @Body() { useModel }: UpdateInsightSettingsDto,
  ): Promise<InsightSettings> {
    return this.service.updateSettings(userId, useModel);
  }

  @Get('questions')
  @ApiOperation({ summary: 'The latest questions and answers' })
  @ApiOkResponse({ type: AnswersResponseDto })
  answers(@Auth() { userId }: AuthContext): Promise<Answer[]> {
    return this.service.answers(userId);
  }

  @Post('questions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask about your own records' })
  @ApiOkResponse({ type: AnswerResponseDto })
  ask(@Auth() { userId }: AuthContext, @Body() { question }: AskDto): Promise<Answer> {
    return this.service.ask(userId, question);
  }

  @Delete('questions')
  @ApiOperation({ summary: 'Delete all questions and answers' })
  async clear(@Auth() { userId }: AuthContext): Promise<null> {
    await this.service.clearAnswers(userId);
    return null;
  }

  @Get('reports')
  @ApiOperation({ summary: 'The latest weekly reports' })
  @ApiOkResponse({ type: ReportsResponseDto })
  reports(@Auth() { userId }: AuthContext): Promise<Report[]> {
    return this.service.reports(userId);
  }

  @Post('reports')
  @HttpCode(200)
  @ApiOperation({ summary: 'Write the report for the last full week again' })
  @ApiOkResponse({ type: ReportResponseDto })
  createReport(@Auth() { userId }: AuthContext): Promise<Report> {
    return this.service.createReport(userId);
  }
}
