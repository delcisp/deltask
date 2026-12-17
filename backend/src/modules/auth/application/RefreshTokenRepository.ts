export type RefreshTokenRecord = {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  rotatedAt: Date | null;
  replacedById: string | null;
};

export interface RefreshTokenRepository {
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  create(data: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord>;
  /** Marca como rotacionado só se ainda estiver ativo. Retorna false se outra requisição chegou antes. */
  markRotated(id: string, replacedById: string, at: Date): Promise<boolean>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  revokeAllForUser(userId: string, at: Date): Promise<void>;
  /** true se algum token da família foi revogado (logout, troca de senha ou reuso). */
  isFamilyRevoked(familyId: string): Promise<boolean>;
}
