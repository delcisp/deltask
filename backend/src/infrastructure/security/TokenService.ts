import { createHash, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

export type AccessTokenClaims = { userId: string };

export interface AccessTokenService {
  sign(claims: AccessTokenClaims): Promise<string>;
  /** Retorna null para qualquer token inválido, expirado ou com algoritmo, emissor ou audiência errados. */
  verify(token: string): Promise<AccessTokenClaims | null>;
}

type JwtOptions = { secret: string; issuer: string; audience: string; ttlSeconds: number };

const ALGORITHM = 'HS256';

export class JoseAccessTokenService implements AccessTokenService {
  private readonly key: Uint8Array;

  constructor(private readonly options: JwtOptions) {
    this.key = new TextEncoder().encode(options.secret);
  }

  sign({ userId }: AccessTokenClaims): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(this.options.issuer)
      .setAudience(this.options.audience)
      .setIssuedAt()
      .setExpirationTime(`${this.options.ttlSeconds}s`)
      .sign(this.key);
  }

  async verify(token: string): Promise<AccessTokenClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        issuer: this.options.issuer,
        audience: this.options.audience,
      });
      return typeof payload.sub === 'string' ? { userId: payload.sub } : null;
    } catch {
      return null;
    }
  }
}

/** Refresh token opaco: só o hash SHA-256 vai para o banco. */
export function generateOpaqueToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashOpaqueToken(token) };
}

export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
