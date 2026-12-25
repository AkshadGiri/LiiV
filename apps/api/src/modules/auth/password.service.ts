import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** Argon2id with the OWASP minimum: 19 MiB, two passes, one lane. */
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class PasswordService {
  private readonly decoy = hash('decoy-password', OPTIONS);

  hash(password: string): Promise<string> {
    return hash(password, OPTIONS);
  }

  /** Does the same work when there is no hash, so timing does not reveal which emails exist. */
  async verify(storedHash: string | null | undefined, password: string): Promise<boolean> {
    const matches = await verify(storedHash ?? (await this.decoy), password);
    return Boolean(storedHash) && matches;
  }
}
