import { type AddressInfo, createServer, type Server, type Socket } from 'node:net';
import { parseEnv } from '../../src/config/env';
import { createMailTransport } from '../../src/modules/mail/mail.service';
import { TEST_ENV } from '../integration/test-env';

/** A mail server without encryption that accepts everything. */
function plainServer(commands: string[]): Server {
  return createServer((socket: Socket) => {
    let inBody = false;
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString();
      if (inBody) {
        if (text.endsWith('\r\n.\r\n')) {
          inBody = false;
          socket.write('250 ok\r\n');
        }
        return;
      }
      const command = text.slice(0, 4).toUpperCase();
      commands.push(command);
      inBody = command === 'DATA';
      if (command === 'STAR') socket.write('502 not supported\r\n');
      else if (inBody) socket.write('354 go\r\n');
      else if (command === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    });
    socket.on('error', () => undefined);
  });
}

describe('mail transport', () => {
  const commands: string[] = [];
  const server = plainServer(commands);
  const send = (NODE_ENV: string, query = '') => {
    const { port } = server.address() as AddressInfo;
    const env = parseEnv({ ...TEST_ENV, NODE_ENV, SMTP_URL: `smtp://127.0.0.1:${port}${query}` });
    return createMailTransport(env)!.sendMail({
      from: 'a@example.test',
      to: 'b@example.test',
      subject: 's',
      text: 't',
    });
  };

  beforeAll(() => new Promise<void>((done) => server.listen(0, '127.0.0.1', done)));
  afterAll(() => new Promise((done) => server.close(done)));
  beforeEach(() => commands.splice(0));

  it('never sends unencrypted mail in production', async () => {
    await expect(send('production')).rejects.toThrow();
    expect(commands).not.toContain('MAIL');
  });

  it('gives up on a server that does not answer', () => {
    const env = parseEnv({ ...TEST_ENV, SMTP_URL: 'smtp://user:p%40ss@mail.example.test:2525' });
    const { options } = createMailTransport(env) as unknown as { options: object };
    expect(options).toMatchObject({
      host: 'mail.example.test',
      port: 2525,
      auth: { user: 'user', pass: 'p@ss' },
      connectionTimeout: 5_000,
      socketTimeout: 10_000,
    });
  });

  it('allows unencrypted mail during development, or when the address says so', async () => {
    await send('development');
    await send('production', '/?requireTLS=false');
    expect(commands.filter((command) => command === 'MAIL')).toHaveLength(2);
  });
});
