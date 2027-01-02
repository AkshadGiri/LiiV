import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { OriginGuard } from './common/origin.guard';
import { RateLimitGuard } from './common/rate-limit.guard';
import { assignRequestId } from './common/request-id';
import { ResponseInterceptor } from './common/response.interceptor';
import { ConfigModule } from './config/config.module';
import type { Env } from './config/env';
import { DatabaseModule } from './database/database.module';
import { JobsModule } from './jobs/jobs.module';
import { AccountModule } from './modules/account/account.module';
import { ActivitiesModule } from './modules/activities/activities.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthGuard } from './modules/auth/auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { DashboardsModule } from './modules/dashboards/dashboards.module';
import { DeveloperModule } from './modules/developer/developer.module';
import { DemoModule } from './modules/demo/demo.module';
import { EventsModule } from './modules/events/events.module';
import { GoalsModule } from './modules/goals/goals.module';
import { HealthModule } from './modules/health/health.module';
import { ImportsModule } from './modules/imports/imports.module';
import { InsightsModule } from './modules/insights/insights.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { PublicApiModule } from './modules/public-api/public-api.module';
import { RedisModule } from './redis/redis.module';

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env),
        LoggerModule.forRoot({
          pinoHttp: {
            level: env.LOG_LEVEL,
            genReqId: assignRequestId,
            // Allow-list what is logged: no headers, bodies or query strings.
            serializers: {
              req: (req: { id: string; method: string; url: string }) => ({
                id: req.id,
                method: req.method,
                path: req.url.split('?')[0],
              }),
              res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
            },
          },
        }),
        DatabaseModule,
        RedisModule,
        JobsModule,
        AuditModule,
        EventsModule,
        AuthModule,
        AccountModule,
        AnalyticsModule,
        ActivitiesModule,
        DemoModule,
        IntegrationsModule,
        ImportsModule,
        InsightsModule,
        DashboardsModule,
        GoalsModule,
        DeveloperModule,
        PublicApiModule,
        MaintenanceModule,
        HealthModule,
      ],
      providers: [
        // Guards run in this order; the last one denies any route not marked @Public().
        { provide: APP_GUARD, useClass: OriginGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_PIPE, useClass: ZodValidationPipe },
        { provide: APP_FILTER, useClass: ApiExceptionFilter },
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
      ],
    };
  }
}
