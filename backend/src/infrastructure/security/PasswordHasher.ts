import bcrypt from 'bcrypt';

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
  /** Gasta o mesmo tempo de uma verificação real, para o login não revelar se o e-mail existe. */
  verifyDummy(plain: string): Promise<void>;
}

export class BcryptPasswordHasher implements PasswordHasher {
  private readonly dummyHash: Promise<string>;

  constructor(private readonly cost = 12) {
    this.dummyHash = bcrypt.hash('deltask-dummy-password-1', cost);
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.cost);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  async verifyDummy(plain: string): Promise<void> {
    await bcrypt.compare(plain, await this.dummyHash);
  }
}
