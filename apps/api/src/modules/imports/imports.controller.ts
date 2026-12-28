import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type ImportInfo, importSchema, startImportSchema } from '@liiv/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { envelope } from '../../common/envelope';
import { RateLimit } from '../../common/rate-limit.guard';
import { Auth } from '../auth/auth.guard';
import type { AuthContext } from '../auth/session.service';
import { ImportsService } from './imports.service';

class StartImportQueryDto extends createZodDto(startImportSchema) {}
class ImportParamDto extends createZodDto(z.object({ id: z.uuid() })) {}
class ImportResponseDto extends createZodDto(envelope(importSchema)) {}
class ImportsResponseDto extends createZodDto(envelope(z.array(importSchema))) {}

@ApiTags('CSV imports')
@ApiCookieAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  @ApiOperation({ summary: 'The latest imports' })
  @ApiOkResponse({ type: ImportsResponseDto })
  list(@Auth() auth: AuthContext): Promise<ImportInfo[]> {
    return this.imports.list(auth.userId);
  }

  @Post()
  @HttpCode(202)
  @RateLimit('import', 20, 60 * 60)
  @ApiOperation({ summary: 'Upload a CSV file and queue its import' })
  @ApiConsumes('text/csv')
  @ApiBody({ schema: { type: 'string' } })
  @ApiAcceptedResponse({ type: ImportResponseDto })
  start(
    @Auth() auth: AuthContext,
    @Query() { kind, fileName }: StartImportQueryDto,
    @Body() content: unknown,
  ): Promise<ImportInfo> {
    // The body is only a string when it was sent as text/csv.
    if (typeof content !== 'string') {
      throw new UnprocessableEntityException('Send the file as text/csv.');
    }
    return this.imports.start(auth.userId, kind, fileName, content);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Undo an import by deleting the records it added' })
  async remove(@Auth() auth: AuthContext, @Param() { id }: ImportParamDto): Promise<null> {
    await this.imports.remove(auth.userId, id);
    return null;
  }
}
