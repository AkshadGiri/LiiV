import { parseEnv } from '../../src/config/env';

const valid = {
  WEB_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://u:s3cret@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379/0',
};

describe('parseEnv', () => {
  it('applies defaults', () => {
    expect(parseEnv(valid)).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 4000,
      TRUST_PROXY_HOPS: 0,
    });
  });

  it('names every invalid variable without echoing values', () => {
    const attempt = () =>
      parseEnv({ ...valid, DATABASE_URL: 'mysql://u:s3cret@h/db', API_PORT: 'x' });
    expect(attempt).toThrow(/API_PORT[\s\S]*DATABASE_URL/);
    expect(attempt).not.toThrow(/s3cret/);
  });

  it.each(['http://localhost:3000/', 'https://liiv.app/path', 'ftp://liiv.app', 'nope'])(
    'rejects WEB_ORIGIN %s',
    (WEB_ORIGIN) => expect(() => parseEnv({ ...valid, WEB_ORIGIN })).toThrow(/WEB_ORIGIN/),
  );

  it('accepts a local model, but not one that runs in a cloud', () => {
    const withModel = (OLLAMA_MODEL: string) => () => parseEnv({ ...valid, OLLAMA_MODEL });
    expect(withModel('some-model:4b')()).toMatchObject({ OLLAMA_MODEL: 'some-model:4b' });
    expect(withModel('')().OLLAMA_MODEL).toBeUndefined();
    expect(withModel('some-model:cloud')).toThrow(/OLLAMA_MODEL/);
    expect(withModel('some-model:120b-cloud')).toThrow(/OLLAMA_MODEL/);
  });
});
