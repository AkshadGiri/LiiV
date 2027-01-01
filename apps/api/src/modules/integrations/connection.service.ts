import { Inject, Injectable, Logger } from '@nestjs/common';
import type { IntegrationId } from '@liiv/shared';
import type { Integration, IntegrationProvider } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { type OAuthClient, oauthClient } from '../auth/oauth/oauth.providers';
import { CredentialVault } from './credential-vault';
import { GitHubAdapter } from './github.adapter';
import { GitLabAdapter } from './gitlab.adapter';
import { GoogleCalendarAdapter } from './google-calendar.adapter';
import {
  type Credentials,
  credentialsSchema,
  type IntegrationAdapter,
} from './integration.adapter';
import { ReauthRequiredError } from './provider-client';

/** Refreshing early leaves time to finish a sync with the new token. */
const REFRESH_MARGIN_MS = 10 * 60_000;

export const toProvider = (id: IntegrationId) => id.toUpperCase() as IntegrationProvider;
export const toId = (provider: IntegrationProvider) => provider.toLowerCase() as IntegrationId;

type Owner = Pick<Integration, 'userId' | 'provider'>;

/** Finds adapters and handles their stored credentials. */
@Injectable()
export class ConnectionService {
  private readonly logger = new Logger(ConnectionService.name);
  private readonly adapters: Record<IntegrationProvider, IntegrationAdapter>;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    github: GitHubAdapter,
    googleCalendar: GoogleCalendarAdapter,
    gitlab: GitLabAdapter,
  ) {
    this.adapters = { GITHUB: github, GOOGLE_CALENDAR: googleCalendar, GITLAB: gitlab };
  }

  adapter(provider: IntegrationProvider): IntegrationAdapter {
    return this.adapters[provider];
  }

  /** The OAuth app to use, or null when this server cannot offer the integration. */
  client(provider: IntegrationProvider): OAuthClient | null {
    return this.vault.available
      ? oauthClient(this.env, this.adapter(provider).oauthProvider)
      : null;
  }

  seal(owner: Owner, credentials: Credentials): string {
    return this.vault.seal(JSON.stringify(credentials), contextOf(owner));
  }

  /** Decrypts the credentials, refreshing them first if they are about to expire. */
  async freshCredentials(integration: Integration): Promise<Credentials> {
    const credentials = this.open(integration);
    if (!credentials.expiresAt || credentials.expiresAt > Date.now() + REFRESH_MARGIN_MS) {
      return credentials;
    }
    const adapter = this.adapter(integration.provider);
    const client = this.client(integration.provider);
    if (!adapter.refresh || !client) throw new ReauthRequiredError('Cannot refresh');
    const refreshed = await adapter.refresh(client, credentials);
    await this.prisma.integration.updateMany({
      // Skips the update if the user reconnected meanwhile, which stored newer credentials.
      where: { id: integration.id, credentials: integration.credentials },
      data: { credentials: this.seal(integration, refreshed) },
    });
    return refreshed;
  }

  /** Best effort: the stored tokens are deleted whether or not the provider answers. */
  async revoke(integration: Integration): Promise<void> {
    const client = this.client(integration.provider);
    if (!client) return;
    try {
      // An expired token could not be used to withdraw the access.
      const credentials = await this.freshCredentials(integration);
      const answer = await this.adapter(integration.provider).disconnect(client, credentials);
      if (!answer.ok) throw new Error(`Status ${answer.status}`);
    } catch {
      this.logger.warn(`Could not withdraw ${toId(integration.provider)} access at the provider`);
    }
  }

  private open(integration: Integration): Credentials {
    try {
      const json = this.vault.open(integration.credentials, contextOf(integration));
      return credentialsSchema.parse(JSON.parse(json));
    } catch {
      // The encryption key was changed or lost.
      throw new ReauthRequiredError('Credentials cannot be decrypted');
    }
  }
}

const contextOf = ({ userId, provider }: Owner) => `${userId}:${provider}`;
