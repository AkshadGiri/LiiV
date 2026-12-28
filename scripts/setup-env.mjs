import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const newKey = () => randomBytes(32).toString('base64');

if (!existsSync('.env')) {
  const example = readFileSync('.env.example', 'utf8');
  writeFileSync('.env', example.replace(/^ENCRYPTION_KEY=$/m, `ENCRYPTION_KEY=${newKey()}`));
  console.log('Created .env from .env.example');
} else if (!/^ENCRYPTION_KEY=.+/m.test(readFileSync('.env', 'utf8'))) {
  // Files from before integrations existed. Nothing else in them is touched.
  appendFileSync('.env', `\nENCRYPTION_KEY=${newKey()}\n`);
  console.log('Added a new ENCRYPTION_KEY to .env');
} else {
  console.log('.env already exists; left unchanged');
}
