import type { Database } from '../../../infrastructure/prisma/client.js';
import type {
  RefreshTokenRecord,
  RefreshTokenRepository,
} from '../application/RefreshTokenRepository.js';

export class PrismaRefreshTokenRepository implements RefreshTokenRepository {
  constructor(private readonly db: Database) {}

  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.db.refreshToken.findUnique({ where: { tokenHash } });
  }

  create(data: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord> {
    return this.db.refreshToken.create({ data });
  }

  async markRotated(id: string, replacedById: string, at: Date): Promise<boolean> {
    const { count } = await this.db.refreshToken.updateMany({
      where: { id, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: at, replacedById },
    });
    return count === 1;
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  async isFamilyRevoked(familyId: string): Promise<boolean> {
    const revoked = await this.db.refreshToken.findFirst({
      where: { familyId, revokedAt: { not: null } },
      select: { id: true },
    });
    return revoked !== null;
  }

  async revokeAllForUser(userId: string, at: Date): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }
}
