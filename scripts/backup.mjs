// Saves or restores a PostgreSQL database with the tools in the postgres:16 image.
//   npm run db:backup                     saves BACKUP_DATABASE_URL, or else DATABASE_URL
//   npm run db:restore -- <file>          restores into RESTORE_DATABASE_URL, which must be empty
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const IMAGE = 'postgres:16-alpine';
const [action, file] = process.argv.slice(2);
if (existsSync('.env')) process.loadEnvFile('.env');

if (action === 'backup') backup();
else if (action === 'restore' && file) restore(resolve(file));
else fail('Usage: npm run db:backup, or npm run db:restore -- <file>');

function backup() {
  const url = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) fail('Set BACKUP_DATABASE_URL or DATABASE_URL.');
  const folder = resolve('backups');
  mkdirSync(folder, { recursive: true });
  const name = `liiv-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.dump`;
  // A failed run never leaves a file that looks complete.
  const partial = `${name}.partial`;
  const dump = 'pg_dump "$URL" --format=custom --no-owner --no-acl --file="/backups/$NAME"';
  if (!run(folder, dump, url, partial)) {
    rmSync(join(folder, partial), { force: true });
    fail('The backup failed. Nothing was saved.');
  }
  renameSync(join(folder, partial), join(folder, name));
  const size = Math.ceil(statSync(join(folder, name)).size / 1024);
  console.log(`Saved backups/${name} (${size} KB) from ${new URL(url).hostname}.`);
  console.log('It holds personal data that is not encrypted. Keep it somewhere private.');
}

function restore(path) {
  const url = process.env.RESTORE_DATABASE_URL;
  if (!url) fail('Set RESTORE_DATABASE_URL to an empty database.');
  if (!existsSync(path)) fail(`${path} does not exist.`);
  // All or nothing: a database that already has these tables is left as it was.
  const command =
    'pg_restore --no-owner --no-acl --exit-on-error --single-transaction --dbname="$URL" "/backups/$NAME"';
  if (!run(dirname(path), command, url, basename(path))) {
    fail('The restore failed, and nothing was changed. Is the database empty?');
  }
  console.log(`Restored ${basename(path)} into ${new URL(url).hostname}.`);
}

/** The address goes through the environment, so it never shows up in the process list. */
function run(folder, command, databaseUrl, name) {
  const { status, error } = spawnSync(
    'docker',
    [
      ...['run', '--rm', '--add-host=host.docker.internal:host-gateway'],
      ...['-v', `${folder}:/backups`, '-e', 'URL', '-e', 'NAME', IMAGE, 'sh', '-c', command],
    ],
    {
      stdio: 'inherit',
      env: { ...process.env, URL: forContainer(databaseUrl), NAME: name },
    },
  );
  if (error) fail('Docker could not be started.');
  return status === 0;
}

function forContainer(databaseUrl) {
  const url = new URL(databaseUrl);
  if (['localhost', '127.0.0.1'].includes(url.hostname)) url.hostname = 'host.docker.internal';
  // Prisma adds settings of its own that PostgreSQL's tools refuse.
  for (const key of [...url.searchParams.keys()]) {
    if (key !== 'sslmode' && key !== 'channel_binding') url.searchParams.delete(key);
  }
  return url.toString();
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
