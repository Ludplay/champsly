import type { CreationAttributes } from 'sequelize';
import type { PhaseRepository } from '../../src/shared/repositories/phase.types';
import { Phase } from '../support/offline-models';
import { InMemoryTable } from './in-memory-table';
import { PhaseStatus } from '../../src/shared/value-objects';
import { NotFoundError } from '../../src/shared/errors';

export class InMemoryPhaseRepository implements PhaseRepository {
    readonly table = new InMemoryTable(Phase);

    async getAll(): Promise<Phase[]> {
        return this.table.all();
    }

    async getAllByUser(): Promise<Phase[]> {
        return this.table.all();
    }

    async getOne(id: number): Promise<Phase | null> {
        return this.table.findById(id);
    }

    async create(data: CreationAttributes<Phase>): Promise<Phase> {
        return this.table.insert(data);
    }

    async update(id: number, data: Partial<CreationAttributes<Phase>>): Promise<Phase> {
        const phase = this.table.update(id, data);

        if (!phase) {
            throw new NotFoundError('Phase not found');
        }

        return phase;
    }

    async delete(id: number): Promise<number> {
        return this.table.remove(id);
    }

    async getTournamentPhases(tournamentId: number): Promise<Phase[]> {
        return this.table.where((phase) => phase.tournament_id === tournamentId);
    }

    // The groups phase is the tournament's first phase.
    async getTournamentGroupsPhase(tournamentId: number): Promise<Phase | null> {
        const phases = await this.getTournamentPhases(tournamentId);
        const phasesInOrder = [...phases].sort((first, second) => (first.number ?? 0) - (second.number ?? 0));

        return phasesInOrder[0] ?? null;
    }

    async getOneWithTournament(id: number): Promise<Phase | null> {
        return this.table.findById(id);
    }

    async markFinished(id: number): Promise<boolean> {
        const phase = this.table.findById(id);

        if (!phase || phase.status === PhaseStatus.Finished) {
            return false;
        }

        phase.status = PhaseStatus.Finished;

        return true;
    }
}
