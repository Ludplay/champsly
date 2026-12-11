import type { CreationAttributes } from 'sequelize';
import type { TournamentRepository } from '../../src/shared/repositories/tournament.types';
import { Tournament, Player } from '../support/offline-models';
import { InMemoryTable } from './in-memory-table';
import { NotFoundError } from '../../src/shared/errors';

export class InMemoryTournamentRepository implements TournamentRepository {
    readonly table = new InMemoryTable(Tournament);
    // Stands in for the tournaments_players join table.
    readonly playerIdsByTournament = new Map<number, number[]>();

    async getAll(): Promise<Tournament[]> {
        return this.table.all();
    }

    async getAllByUser(userId: number): Promise<Tournament[]> {
        return this.table.where((tournament) => tournament.user_id === userId);
    }

    async getOne(id: number): Promise<Tournament | null> {
        return this.table.findById(id);
    }

    async create(data: CreationAttributes<Tournament>): Promise<Tournament> {
        const tournament = this.table.insert(data);
        this.attachAddPlayers(tournament);

        return tournament;
    }

    async update(id: number, data: Partial<CreationAttributes<Tournament>>): Promise<Tournament> {
        const tournament = this.table.update(id, data);

        if (!tournament) {
            throw new NotFoundError('Tournament not found');
        }

        return tournament;
    }

    async delete(id: number): Promise<number> {
        return this.table.remove(id);
    }

    // The real association mixin writes the join table; this one records the ids.
    private attachAddPlayers(tournament: Tournament): void {
        tournament.addPlayers = async (players: (Player | number)[] = []) => {
            const playerIds = players.map((player) => (typeof player === 'number' ? player : player.id));
            const currentPlayerIds = this.playerIdsByTournament.get(tournament.id) ?? [];

            this.playerIdsByTournament.set(tournament.id, [...currentPlayerIds, ...playerIds]);
        };
    }
}
