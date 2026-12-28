import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { IMPORT_MAX_BYTES } from '@liiv/shared';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { PublicApiModule } from './modules/public-api/public-api.module';
import { sessionCookieName } from './common/cookies';
import type { Env } from './config/env';

/** HTTP configuration shared by the server and the integration tests. */
export function configureApp(app: NestExpressApplication, env: Env): void {
  app.useLogger(app.get(Logger));
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.use(cookieParser());
  // Setting one parser replaces the defaults, so JSON is listed too.
  app.useBodyParser('json');
  app.useBodyParser('text', { type: 'text/csv', limit: IMPORT_MAX_BYTES });
  app.enableCors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    exposedHeaders: ['x-request-id', 'retry-after'],
  });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('LiiV API')
      .setDescription('Your Entire Life. One Intelligent API.')
      .setVersion('0.1.0')
      .addCookieAuth(sessionCookieName(env))
      .build(),
  );
  SwaggerModule.setup('api/docs', app, cleanupOpenApiDoc(document), {
    jsonDocumentUrl: 'api/openapi.json',
  });

  const publicDocument = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('LiiV public API')
      .setDescription(
        'Read your own LiiV data. Create a key in the developer portal and send it as ' +
          '`Authorization: Bearer liiv_...`. Dates use the timezone of the account.',
      )
      .setVersion('1')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'liiv_...' })
      .build(),
    { include: [PublicApiModule] },
  );
  SwaggerModule.setup('api/v1/docs', app, cleanupOpenApiDoc(publicDocument), {
    jsonDocumentUrl: 'api/v1/openapi.json',
  });
}
