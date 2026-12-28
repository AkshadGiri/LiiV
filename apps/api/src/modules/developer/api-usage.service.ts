import { Injectable, Logger } from '@nestjs/common';
import { type ApiUsage, REQUEST_LOG_DAYS } from '@liiv/shared';
import { PrismaService } from '../../database/prisma.service';

const RECENT = 50;
const DAY_MS = 86_400_000;

export interface RequestEntry {
  apiKeyId: string;
  path: string;
  status: number;
  durationMs: number;
  requestId: string;
}

/** Records API requests. Paths are stored without their query, which can hold search terms. */
@Injectable()
export class ApiUsageService {
  private readonly logger = new Logger(ApiUsageService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Runs after the response was sent, so a failure here never affects the caller. */
  async record(entry: RequestEntry): Promise<void> {
    try {
      await this.prisma.$transaction([
        this.prisma.apiRequest.create({ data: entry }),
        this.prisma.apiKey.updateMany({
          where: { id: entry.apiKeyId },
          data: { lastUsedAt: new Date() },
        }),
      ]);
    } catch (error) {
      this.logger.warn(`API request not recorded (${error instanceof Error ? error.name : ''})`);
    }
  }

  async usage(userId: string): Promise<ApiUsage> {
    const [daily, recent] = await Promise.all([
      this.prisma.$queryRaw<ApiUsage['daily']>`
        SELECT d.day::date::text AS date, count(r.id)::float8 AS requests,
               (count(r.id) FILTER (WHERE r.status >= 400))::float8 AS errors
        FROM user_preferences p
        CROSS JOIN LATERAL generate_series(
          (now() AT TIME ZONE p.timezone)::date - ${REQUEST_LOG_DAYS - 1}::int,
          (now() AT TIME ZONE p.timezone)::date, interval '1 day') AS d(day)
        LEFT JOIN (api_requests r JOIN api_keys k ON k.id = r.api_key_id
                                                 AND k.user_id = ${userId}::uuid)
          ON (r.created_at AT TIME ZONE p.timezone)::date = d.day::date
        WHERE p.user_id = ${userId}::uuid
        GROUP BY d.day ORDER BY d.day`,
      this.prisma.apiRequest.findMany({
        where: { apiKey: { userId } },
        include: { apiKey: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: RECENT,
      }),
    ]);
    return {
      daily,
      recent: recent.map(({ id, path, status, durationMs, requestId, createdAt, apiKey }) => ({
        id,
        keyName: apiKey.name,
        path,
        status,
        durationMs,
        requestId,
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  async deleteOld(): Promise<void> {
    const oldest = new Date(Date.now() - REQUEST_LOG_DAYS * DAY_MS);
    await this.prisma.apiRequest.deleteMany({ where: { createdAt: { lt: oldest } } });
    await this.prisma.apiKey.deleteMany({ where: { revokedAt: { lt: oldest } } });
  }
}
