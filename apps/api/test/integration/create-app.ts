import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { type Env, parseEnv } from '../../src/config/env';
import {
  DEFAULT_OAUTH_ENDPOINTS,
  OAUTH_ENDPOINTS,
} from '../../src/modules/auth/oauth/oauth.providers';
import { MAIL_TRANSPORT, type MailMessage } from '../../src/modules/mail/mail.service';

export const ORIGIN = 'http://localhost:3000';

interface Options {
  env?: Partial<Env>;
  oauthEndpoints?: typeof DEFAULT_OAUTH_ENDPOINTS;
}

export interface TestApp {
  app: NestExpressApplication;
  outbox: MailMessage[];
  /** An independent browser: own cookies and own IP address. */
  browser: () => ReturnType<typeof request.agent>;
  close: () => Promise<void>;
}

const randomIp = () => `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

export async function createApp({
  env: overrides,
  oauthEndpoints,
}: Options = {}): Promise<TestApp> {
  const env = { ...parseEnv(process.env), TRUST_PROXY_HOPS: 1, ...overrides };
  const outbox: MailMessage[] = [];
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue({
      sendMail: (message: MailMessage) => {
        outbox.push(message);
        return Promise.resolve();
      },
    })
    .overrideProvider(OAUTH_ENDPOINTS)
    .useValue(oauthEndpoints ?? DEFAULT_OAUTH_ENDPOINTS)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
  configureApp(app, env);
  await app.init();
  return {
    app,
    outbox,
    browser: () =>
      request.agent(app.getHttpServer()).set({ origin: ORIGIN, 'x-forwarded-for': randomIp() }),
    close: () => app.close(),
  };
}
