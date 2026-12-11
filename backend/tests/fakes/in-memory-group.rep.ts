import type { CreationAttributes } from 'sequelize';
import type { GroupRepository, GroupWithPlayers } from '../../src/shared/repositories/group.types';
import { Group } from '../support/offline-models';
import { InMemoryTable } from './in-memory-table';
import type { InMemoryPlayerRepository } from './in-memory-player.rep';
import { NotFoundError } from '../../src/shared/errors';

export class InMemoryGroupRepository implements GroupRepository {
    readonly table = new InMemoryTable(Group);
    // Stands in for the groups_players join table.
    readonly playerIdsByGroup = new Map<number, number[]>();
    private playerRepository: InMemoryPlayerRepository;

    constructor(playerRepository: InMemoryPlayerRepository) {
        this.playerRepository = playerRepository;
    }

    async getAll(): Promise<Group[]> {
        return this.table.all();
    }

    async getAllByUser(): Promise<Group[]> {
        return this.table.all();
    }

    async getTournamentGroups(tournamentId: number): Promise<GroupWithPlayers[]> {
        const groups = this.table.where((group) => group.tournament_id === tournamentId);

        return groups.map((group) => this.toGroupWithPlayers(group));
    }

    async getOne(id: number): Promise<Group | null> {
        return this.table.findById(id);
    }

    async create(data: CreationAttributes<Group>): Promise<Group> {
        return this.table.insert(data);
    }

    async update(id: number, data: Partial<CreationAttributes<Group>>): Promise<Group> {
        const group = this.table.update(id, data);

        if (!group) {
            throw new NotFoundError('Group not found');
        }

        return group;
    }

    async delete(id: number): Promise<number> {
        return this.table.remove(id);
    }

    async addPlayerInGroup(playerId: number, groupId: number): Promise<[number, number]> {
        const currentPlayerIds = this.playerIdsByGroup.get(groupId) ?? [];
        this.playerIdsByGroup.set(groupId, [...currentPlayerIds, playerId]);

        return [playerId, groupId];
    }

    private toGroupWithPlayers(group: Group): GroupWithPlayers {
        const playerIds = this.playerIdsByGroup.get(group.id) ?? [];
        const players = playerIds
            .map((playerId) => this.playerRepository.table.findById(playerId))
            .filter((player) => player !== null)
            .map((player) => player.get({ plain: true }));

        return {
            ...group.get({ plain: true }),
            Players: players
        };
    }
}
