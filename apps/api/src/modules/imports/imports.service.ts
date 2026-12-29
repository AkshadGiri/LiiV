import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common';
import { importSchema, type ImportInfo, type ImportKind } from '@liiv/shared';
import type { Import, ImportKind as DbImportKind, Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.service';
import { type JobContext, JobsService, PermanentJobError } from '../../jobs/jobs.service';
import { ActivityWriter } from '../activities/activity.writer';
import { AuditService } from '../audit/audit.service';
import { EventsService } from '../events/events.service';
import { CsvFileError, parseCsv } from './csv.parser';

const JOB = 'import';
const HISTORY = 20;
const jobSchema = z.object({ importId: z.uuid() });

const LIST_SELECT = {
  id: true,
  kind: true,
  fileName: true,
  status: true,
  imported: true,
  duplicates: true,
  invalid: true,
  errors: true,
  message: true,
  createdAt: true,
} satisfies Prisma.ImportSelect;

@Injectable()
export class ImportsService implements OnModuleInit {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly writer: ActivityWriter,
    private readonly audit: AuditService,
    private readonly events: EventsService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(JOB, (data, context) =>
      this.process(jobSchema.parse(data).importId, context),
    );
  }

  async list(userId: string): Promise<ImportInfo[]> {
    const rows = await this.prisma.import.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: HISTORY,
      select: LIST_SELECT,
    });
    return rows.map(toImportInfo);
  }

  async start(
    userId: string,
    kind: ImportKind,
    fileName: string,
    content: string,
  ): Promise<ImportInfo> {
    // Postgres text cannot hold NUL, which only appears in files that are not text.
    if (content.trim() === '' || content.includes('\0')) {
      throw new UnprocessableEntityException('This is not a readable CSV file.');
    }
    const { isDemo } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (isDemo) throw new ForbiddenException('Demo workspaces cannot import real data.');
    const row = await this.prisma.import.create({
      data: { userId, kind: kind.toUpperCase() as DbImportKind, fileName, content },
      select: LIST_SELECT,
    });
    try {
      await this.jobs.add(JOB, row.id, { importId: row.id });
    } catch (error) {
      await this.fail(row.id, 'The import could not be started. Please try again.');
      throw error;
    }
    await this.audit.record(userId, 'import.created', { kind });
    return toImportInfo(row);
  }

  /** Deletes the import together with every record it added. */
  async remove(userId: string, id: string): Promise<void> {
    const row = await this.prisma.import.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Import not found.');
    if (row.status === 'QUEUED' || row.status === 'RUNNING') {
      throw new ConflictException('Wait for this import to finish.');
    }
    await this.writer.remove(userId, { importId: id }, async (tx) => {
      await tx.import.deleteMany({ where: { id } });
    });
    await this.audit.record(userId, 'import.removed');
  }

  /** Releases imports whose job was lost. */
  async failLost(): Promise<void> {
    const suspects = await this.prisma.import.findMany({
      where: {
        status: { in: ['QUEUED', 'RUNNING'] },
        createdAt: { lt: new Date(Date.now() - 10 * 60_000) },
      },
      select: { id: true },
    });
    for (const { id } of suspects) {
      if (!(await this.jobs.exists(id))) await this.fail(id, 'The import was interrupted.');
    }
  }

  private async process(id: string, context: JobContext): Promise<void> {
    const row = await this.prisma.import.findUnique({
      where: { id },
      include: { user: { select: { preference: { select: { timezone: true } } } } },
    });
    // Without content, an earlier attempt has already finished.
    if (!row?.content) return;
    await this.prisma.import.update({ where: { id }, data: { status: 'RUNNING' } });
    try {
      await this.store(row, row.content, row.user.preference?.timezone ?? 'UTC');
    } catch (error) {
      if (error instanceof CsvFileError) {
        await this.fail(id, error.message);
        throw new PermanentJobError('Unreadable file');
      }
      this.logger.error('Import failed', error instanceof Error ? error.stack : undefined);
      if (context.lastAttempt) await this.fail(id, 'The import failed. Please try again.');
      throw error;
    }
  }

  private async store(row: Import, content: string, timezone: string): Promise<void> {
    const kind = row.kind.toLowerCase() as ImportKind;
    const { records, invalid, errors } = parseCsv(kind, content, timezone);
    let imported = 0;
    await this.writer.write(row.userId, records, {
      sourceId: 'csv',
      importId: row.id,
      // Commits with the records, so a retry can never count its own work as duplicates.
      after: async (tx, { created, unchanged }) => {
        imported = created;
        await tx.import.update({
          where: { id: row.id },
          data: {
            status: 'SUCCEEDED',
            content: null,
            imported: created,
            duplicates: unchanged,
            invalid,
            errors,
          },
        });
      },
    });
    await this.events.emit(
      row.userId,
      {
        type: 'import.completed',
        category: row.kind,
        data: { importId: row.id, kind, imported, invalid },
      },
      {
        tone: 'INFO',
        title: 'Import finished',
        detail: `${row.fileName}: ${imported} added, ${invalid} not readable.`,
        href: '/integrations',
      },
    );
  }

  private async fail(id: string, message: string): Promise<void> {
    await this.prisma.import.updateMany({
      where: { id },
      data: { status: 'FAILED', content: null, message },
    });
  }
}

function toImportInfo(row: Prisma.ImportGetPayload<{ select: typeof LIST_SELECT }>): ImportInfo {
  return {
    ...row,
    kind: row.kind.toLowerCase() as ImportKind,
    errors: importSchema.shape.errors.parse(row.errors),
    createdAt: row.createdAt.toISOString(),
  };
}
