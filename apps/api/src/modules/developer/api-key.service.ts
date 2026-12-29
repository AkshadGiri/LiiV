import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ACTIVITY_CATEGORIES,
  type ApiKeyInfo,
  type ApiScope,
  apiScopeSchema,
  type CreateApiKeyInput,
  MAX_API_KEYS,
  type NewApiKey,
  SCOPE_BY_CATEGORY,
} from '@liiv/shared';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createToken, hashToken } from '../../common/tokens';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';

/** Makes leaked keys recognizable to people and secret scanners. */
const PREFIX = 'liiv_';
const PREVIEW_LENGTH = PREFIX.length + 6;
const BEARER = /^Bearer (liiv_[\w-]{43})$/i;
const DAY_MS = 86_400_000;

const INCLUDE = { _count: { select: { requests: true } } } satisfies Prisma.ApiKeyInclude;
type KeyRow = Prisma.ApiKeyGetPayload<{ include: typeof INCLUDE }>;

export interface ApiKeyContext {
  keyId: string;
  userId: string;
  /** What the key may read now. */
  scopes: ApiScope[];
  /** Permissions of the key that the user's privacy settings hold back. */
  blocked: ApiScope[];
}

const createSecret = () => {
  const secret = PREFIX + createToken();
  return {
    secret,
    stored: { tokenHash: hashToken(secret), preview: secret.slice(0, PREVIEW_LENGTH) },
  };
};

@Injectable()
export class ApiKeyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<ApiKeyInfo[]> {
    const rows = await this.prisma.apiKey.findMany({
      where: { userId, revokedAt: null },
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toInfo);
  }

  async create(
    userId: string,
    { name, scopes, expiresInDays }: CreateApiKeyInput,
  ): Promise<NewApiKey> {
    if ((await this.prisma.apiKey.count({ where: { userId, revokedAt: null } })) >= MAX_API_KEYS) {
      throw new ConflictException(`You can have up to ${MAX_API_KEYS} keys. Revoke one first.`);
    }
    const { secret, stored } = createSecret();
    const row = await this.prisma.apiKey.create({
      data: {
        userId,
        name,
        scopes,
        expiresAt: expiresInDays && new Date(Date.now() + expiresInDays * DAY_MS),
        ...stored,
      },
      include: INCLUDE,
    });
    await this.audit.record(userId, 'api_key.created', { keyId: row.id });
    return { ...toInfo(row), secret };
  }

  /** Replaces the secret. The old one stops working at once. */
  async rotate(userId: string, id: string): Promise<NewApiKey> {
    const { secret, stored } = createSecret();
    const { count } = await this.prisma.apiKey.updateMany({
      where: {
        id,
        userId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      data: stored,
    });
    if (count === 0) throw new NotFoundException('This key does not exist or has expired.');
    const row = await this.prisma.apiKey.findUniqueOrThrow({ where: { id }, include: INCLUDE });
    await this.audit.record(userId, 'api_key.rotated', { keyId: id });
    return { ...toInfo(row), secret };
  }

  /** The row stays for a while, so recent requests still show which key made them. */
  async revoke(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.apiKey.updateMany({
      where: { id, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('API key not found.');
    await this.audit.record(userId, 'api_key.revoked', { keyId: id });
  }

  async authenticate(authorization: string | undefined): Promise<ApiKeyContext | null> {
    const secret = BEARER.exec(authorization ?? '')?.[1];
    if (!secret) return null;
    const key = await this.prisma.apiKey.findUnique({
      where: { tokenHash: hashToken(secret) },
      include: {
        user: {
          select: { demoExpiresAt: true, preference: { select: { apiCategories: true } } },
        },
      },
    });
    const now = new Date();
    if (!key || key.revokedAt) return null;
    if (key.expiresAt && key.expiresAt <= now) return null;
    if (key.user.demoExpiresAt && key.user.demoExpiresAt <= now) return null;
    const open = key.user.preference?.apiCategories ?? [];
    const hidden = ACTIVITY_CATEGORIES.filter((category) => !open.includes(category)).map(
      (category) => SCOPE_BY_CATEGORY[category],
    );
    const granted = parseScopes(key.scopes);
    return {
      keyId: key.id,
      userId: key.userId,
      scopes: granted.filter((scope) => !hidden.includes(scope)),
      blocked: granted.filter((scope) => hidden.includes(scope)),
    };
  }
}

const parseScopes = (scopes: string[]) => z.array(apiScopeSchema).parse(scopes);

function toInfo(row: KeyRow): ApiKeyInfo {
  return {
    id: row.id,
    name: row.name,
    preview: row.preview,
    scopes: parseScopes(row.scopes),
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    requestCount: row._count.requests,
  };
}
