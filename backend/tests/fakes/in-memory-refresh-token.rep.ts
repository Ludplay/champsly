import type { CreationAttributes } from 'sequelize';
import type { RefreshTokenRepository } from '../../src/shared/repositories/refresh-token.types';
import { RefreshToken } from '../support/offline-models';
import { InMemoryTable, notImplemented } from './in-memory-table';

export class InMemoryRefreshTokenRepository implements RefreshTokenRepository {
    readonly table = new InMemoryTable(RefreshToken);

    async create(data: CreationAttributes<RefreshToken>): Promise<RefreshToken> {
        return this.table.insert(data);
    }

    async findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
        const [refreshToken] = this.table.where((candidate) => candidate.token_hash === tokenHash);

        return refreshToken ?? null;
    }

    async revoke(): Promise<void> {
        return notImplemented('revoke');
    }

    async revokeChain(): Promise<void> {
        return notImplemented('revokeChain');
    }
}
