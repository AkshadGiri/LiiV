import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { type Env, parseEnv } from '../../src/config/env';

export async function createApp(overrides: Partial<Env> = {}): Promise<NestExpressApplication> {
  const env = { ...parseEnv(process.env), ...overrides };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
  configureApp(app, env);
  return app.init();
}
