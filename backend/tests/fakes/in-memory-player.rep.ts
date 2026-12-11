import type { CreationAttributes } from 'sequelize';
import type { PlayerRepository } from '../../src/shared/repositories/player.types';
import { Player } from '../support/offline-models';
import { InMemoryTable } from './in-memory-table';
import { NotFoundError } from '../../src/shared/errors';

export class InMemoryPlayerRepository implements PlayerRepository {
    readonly table = new InMemoryTable(Player);

    async getAllByUser(userId: number): Promise<Player[]> {
        return this.table.where((player) => player.user_id === userId);
    }

    async countOwnedByUser(ids: number[], userId: number): Promise<number> {
        const ownedPlayers = this.table.where((player) => ids.includes(player.id) && player.user_id === userId);

        return ownedPlayers.length;
    }

    async getOne(id: number): Promise<Player | null> {
        return this.table.findById(id);
    }

    async create(data: CreationAttributes<Player>): Promise<Player> {
        return this.table.insert(data);
    }

    async update(id: number, data: Partial<CreationAttributes<Player>>): Promise<Player> {
        const player = this.table.update(id, data);

        if (!player) {
            throw new NotFoundError('Player not found');
        }

        return player;
    }

    async delete(id: number): Promise<number> {
        return this.table.remove(id);
    }
}
