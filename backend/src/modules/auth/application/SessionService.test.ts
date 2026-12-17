import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AccessTokenService } from '../../../infrastructure/security/TokenService.js';
import { hashOpaqueToken } from '../../../infrastructure/security/TokenService.js';
import type { RefreshTokenRecord, RefreshTokenRepository } from './RefreshTokenRepository.js';
import { ROTATION_GRACE_MS, SessionService } from './SessionService.js';

class InMemoryRefreshTokens implements RefreshTokenRepository {
  readonly records: RefreshTokenRecord[] = [];

  async findByHash(tokenHash: string) {
    return this.records.find((r) => r.tokenHash === tokenHash) ?? null;
  }
  async create(data: { userId: string; tokenHash: string; familyId: string; expiresAt: Date }) {
    const record = {
      ...data,
      id: randomUUID(),
      revokedAt: null,
      rotatedAt: null,
      replacedById: null,
    };
    this.records.push(record);
    return record;
  }
  async markRotated(id: string, replacedById: string, at: Date) {
    const record = this.records.find((r) => r.id === id && !r.rotatedAt && !r.revokedAt);
    if (!record) return false;
    Object.assign(record, { rotatedAt: at, replacedById });
    return true;
  }
  async revokeFamily(familyId: string, at: Date) {
    this.records
      .filter((r) => r.familyId === familyId && !r.revokedAt)
      .forEach((r) => (r.revokedAt = at));
  }
  async isFamilyRevoked(familyId: string) {
    return this.records.some((r) => r.familyId === familyId && r.revokedAt !== null);
  }
  async revokeAllForUser(userId: string, at: Date) {
    this.records
      .filter((r) => r.userId === userId && !r.revokedAt)
      .forEach((r) => (r.revokedAt = at));
  }
}

const fakeAccessTokens: AccessTokenService = {
  sign: async ({ userId }) => `access-${userId}`,
  verify: async () => null,
};

describe('SessionService', () => {
  let now: number;
  let repo: InMemoryRefreshTokens;
  let service: SessionService;

  beforeEach(() => {
    now = Date.parse('2026-12-17T12:00:00Z');
    repo = new InMemoryRefreshTokens();
    service = new SessionService(
      repo,
      fakeAccessTokens,
      { now: () => new Date(now) },
      { refreshTtlDays: 30 },
    );
  });

  it('abre uma sessão guardando só o hash do refresh token', async () => {
    const session = await service.open('user-1');
    expect(repo.records).toHaveLength(1);
    expect(repo.records[0]!.tokenHash).toBe(hashOpaqueToken(session.refreshToken));
    expect(repo.records[0]!.tokenHash).not.toBe(session.refreshToken);
  });

  it('rotaciona: o token antigo fica marcado e um novo é emitido na mesma família', async () => {
    const first = await service.open('user-1');
    const second = await service.rotate(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    const [old, current] = repo.records;
    expect(old!.rotatedAt).not.toBeNull();
    expect(old!.replacedById).toBe(current!.id);
    expect(current!.familyId).toBe(old!.familyId);
  });

  it('aceita o token antigo dentro da janela de 30 s (abas simultâneas)', async () => {
    const first = await service.open('user-1');
    await service.rotate(first.refreshToken);
    now += ROTATION_GRACE_MS - 1_000;
    await expect(service.rotate(first.refreshToken)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('reuso fora da janela revoga a família inteira', async () => {
    const first = await service.open('user-1');
    const second = await service.rotate(first.refreshToken);
    now += ROTATION_GRACE_MS + 1_000;
    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_REUSED',
    });
    await expect(service.rotate(second.refreshToken)).rejects.toMatchObject({
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('rejeita token expirado ou desconhecido', async () => {
    const first = await service.open('user-1');
    now += 31 * 24 * 60 * 60 * 1000;
    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({ status: 401 });
    await expect(service.rotate('desconhecido')).rejects.toMatchObject({ status: 401 });
  });

  it('não deixa a rotação ressuscitar uma família revogada no meio do caminho', async () => {
    const first = await service.open('user-1');
    const originalCreate = repo.create.bind(repo);
    repo.create = async (data) => {
      // Simula um logout que chega entre a leitura do token e a criação do sucessor.
      await repo.revokeFamily(data.familyId, new Date(now));
      return originalCreate(data);
    };
    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({
      code: 'INVALID_REFRESH_TOKEN',
    });
    expect(repo.records.every((r) => r.revokedAt !== null)).toBe(true);
  });

  it('logout revoga a família do token apresentado', async () => {
    const first = await service.open('user-1');
    await service.revoke(first.refreshToken);
    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({ status: 401 });
  });
});
