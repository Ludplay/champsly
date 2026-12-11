import type { CreationAttributes } from 'sequelize';
import type { MatchRepository } from '../../src/shared/repositories/match.types';
import { Match } from '../support/offline-models';
import { InMemoryTable, notImplemented } from './in-memory-table';
import { MatchStatus } from '../../src/shared/value-objects';
import { NotFoundError } from '../../src/shared/errors';

const DEFAULT_SCORE = 0;

export class InMemoryMatchRepository implements MatchRepository {
    readonly table = new InMemoryTable(Match);

    async getAll(): Promise<Match[]> {
        return this.table.all();
    }

    async getAllByUser(): Promise<Match[]> {
        return this.table.all();
    }

    async getTournamentMatches(): Promise<Match[]> {
        return notImplemented('getTournamentMatches');
    }

    async getOne(id: number): Promise<Match | null> {
        return this.table.findById(id);
    }

    async create(data: CreationAttributes<Match>): Promise<Match> {
        // Mirrors the column defaults.
        const record = {
            player1_score: DEFAULT_SCORE,
            player2_score: DEFAULT_SCORE,
            winner_player_id: null,
            ...data
        };

        return this.table.insert(record);
    }

    async update(id: number, data: Partial<CreationAttributes<Match>>): Promise<Match> {
        const match = this.table.update(id, data);

        if (!match) {
            throw new NotFoundError('Match not found');
        }

        return match;
    }

    async delete(id: number): Promise<number> {
        return this.table.remove(id);
    }

    async phaseMatchesExist(phaseId: number): Promise<Match | null> {
        const phaseMatches = this.table.where((match) => match.phase_id === phaseId);

        return phaseMatches[0] ?? null;
    }

    async hasUnfinishedMatches(phaseId: number): Promise<boolean> {
        const unfinishedMatches = this.table.where((match) => match.phase_id === phaseId && match.status !== MatchStatus.Finished);

        return unfinishedMatches.length > 0;
    }

    async createMany(data: CreationAttributes<Match>[]): Promise<Match[]> {
        const createdMatches: Match[] = [];

        for (const record of data) {
            const match = await this.create(record);
            createdMatches.push(match);
        }

        return createdMatches;
    }
}
