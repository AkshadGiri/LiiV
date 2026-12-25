import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { TEST_ENV } from './test-env';

export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', {
    cwd: resolve(__dirname, '../../../..'),
    env: { ...process.env, ...TEST_ENV },
    stdio: 'pipe',
  });
}
