import { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../infrastructure/prisma/client.js';
import type {
  CreateUserData,
  UpdateUserData,
  UserRepository,
} from '../application/UserRepository.js';
import type { UserRecord } from '../domain/User.js';
import { EmailInUseError } from '../domain/errors.js';

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  findById(id: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { email } });
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    try {
      return await this.db.user.create({ data });
    } catch (error) {
      throw mapUniqueEmail(error);
    }
  }

  async update(id: string, data: UpdateUserData): Promise<UserRecord> {
    try {
      return await this.db.user.update({ where: { id }, data });
    } catch (error) {
      throw mapUniqueEmail(error);
    }
  }

  async delete(id: string): Promise<void> {
    await this.db.user.delete({ where: { id } });
  }
}

function mapUniqueEmail(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new EmailInUseError();
  }
  return error;
}
