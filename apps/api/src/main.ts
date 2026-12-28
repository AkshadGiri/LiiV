import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './config/env';

/**
 * Longer than the 60 s for which common load balancers keep idle connections. Otherwise they could reuse a
 * connection at the moment the API closes it, and the request would fail.
 */
const KEEP_ALIVE_MS = 65_000;

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), {
    bufferLogs: true,
  });
  configureApp(app, env);
  app.getHttpServer().keepAliveTimeout = KEEP_ALIVE_MS;
  await app.listen(env.API_PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
