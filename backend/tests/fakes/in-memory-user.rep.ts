import type { CreationAttributes } from 'sequelize';
import type { UserRepository } from '../../src/shared/repositories/user.types';
import { User } from '../support/offline-models';
import { InMemoryTable } from './in-memory-table';
import { ConflictError, NotFoundError } from '../../src/shared/errors';

export class InMemoryUserRepository implements UserRepository {
    readonly table = new InMemoryTable(User);

    async findById(id: number): Promise<User | null> {
        return this.table.findById(id);
    }

    async findByEmail(email: string): Promise<User | null> {
        const [user] = this.table.where((candidate) => candidate.email === email);

        return user ?? null;
    }

    // Mirrors the unique index on email, which the real repository turns into a ConflictError.
    async create(data: CreationAttributes<User>): Promise<User> {
        const existingUser = await this.findByEmail(data.email);

        if (existingUser) {
            throw new ConflictError('An account with this email already exists');
        }

        return this.table.insert(data);
    }

    async update(id: number, data: Partial<CreationAttributes<User>>): Promise<User> {
        const user = this.table.update(id, data);

        if (!user) {
            throw new NotFoundError('User not found');
        }

        return user;
    }
}
