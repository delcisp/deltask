import { randomUUID } from 'node:crypto';
import { UnauthorizedError } from '../../../shared/errors/AppError.js';
import type { Clock } from '../../../shared/clock.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  type AccessTokenService,
} from '../../../infrastructure/security/TokenService.js';
import type { RefreshTokenRepository } from './RefreshTokenRepository.js';

/** Janela em que um refresh recém-rotacionado ainda é aceito (abas simultâneas, ADR-005). */
export const ROTATION_GRACE_MS = 30_000;

export type IssuedSession = {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  userId: string;
};

type SessionOptions = { refreshTtlDays: number };

export class SessionService {
  constructor(
    private readonly tokens: RefreshTokenRepository,
    private readonly accessTokens: AccessTokenService,
    private readonly clock: Clock,
    private readonly options: SessionOptions,
  ) {}

  /** Abre uma sessão nova (família nova). */
  async open(userId: string): Promise<IssuedSession> {
    const { session } = await this.issue(userId, randomUUID());
    return session;
  }

  /**
   * Rotaciona o refresh token. Reuso fora da janela de tolerância revoga a família inteira,
   * porque indica que o token pode ter sido roubado.
   */
  async rotate(presentedToken: string): Promise<IssuedSession> {
    const now = this.clock.now();
    const record = await this.tokens.findByHash(hashOpaqueToken(presentedToken));

    if (!record || record.revokedAt || record.expiresAt <= now) {
      throw new UnauthorizedError('INVALID_REFRESH_TOKEN', 'Sessão expirada. Entre novamente.');
    }

    if (record.rotatedAt) {
      return this.handleReuse(record.userId, record.familyId, record.rotatedAt, now);
    }

    const { session, recordId } = await this.issue(record.userId, record.familyId);
    // Se outra requisição rotacionou o mesmo token ao mesmo tempo, markRotated não altera nada
    // e o token emitido aqui fica como irmão na mesma família (equivalente à janela de tolerância).
    await this.tokens.markRotated(record.id, recordId, now);
    await this.assertFamilyStillValid(record.familyId);
    return session;
  }

  async revoke(presentedToken: string): Promise<void> {
    const record = await this.tokens.findByHash(hashOpaqueToken(presentedToken));
    if (record) await this.tokens.revokeFamily(record.familyId, this.clock.now());
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.tokens.revokeAllForUser(userId, this.clock.now());
  }

  private async handleReuse(
    userId: string,
    familyId: string,
    rotatedAt: Date,
    now: Date,
  ): Promise<IssuedSession> {
    if (now.getTime() - rotatedAt.getTime() <= ROTATION_GRACE_MS) {
      // O banco só guarda hashes, então emitimos um irmão na mesma família.
      const { session } = await this.issue(userId, familyId);
      await this.assertFamilyStillValid(familyId);
      return session;
    }
    await this.tokens.revokeFamily(familyId, now);
    throw new UnauthorizedError('REFRESH_TOKEN_REUSED', 'Sessão encerrada por segurança.');
  }

  /**
   * Fecha a corrida entre rotação e revogação: se um logout, troca de senha ou detecção de reuso
   * revogou a família enquanto o sucessor era criado, o sucessor também é revogado.
   */
  private async assertFamilyStillValid(familyId: string): Promise<void> {
    if (await this.tokens.isFamilyRevoked(familyId)) {
      await this.tokens.revokeFamily(familyId, this.clock.now());
      throw new UnauthorizedError('INVALID_REFRESH_TOKEN', 'Sessão expirada. Entre novamente.');
    }
  }

  private async issue(userId: string, familyId: string) {
    const { token, hash } = generateOpaqueToken();
    const expiresAt = new Date(
      this.clock.now().getTime() + this.options.refreshTtlDays * 24 * 60 * 60 * 1000,
    );
    const record = await this.tokens.create({ userId, tokenHash: hash, familyId, expiresAt });
    const accessToken = await this.accessTokens.sign({ userId });
    return {
      session: { accessToken, refreshToken: token, refreshExpiresAt: expiresAt, userId },
      recordId: record.id,
    };
  }
}
