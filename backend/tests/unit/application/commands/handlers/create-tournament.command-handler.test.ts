import CreateTournamentCommandHandler from '../../../../../src/application/commands/handlers/create-tournament.command-handler';
import { CreateTournamentCommand } from '../../../../../src/application/commands/create-tournament.command';
import { TournamentCreated } from '../../../../../src/shared/events';
import { NotFoundError, ValidationError } from '../../../../../src/shared/errors';
import { PhaseStatus, TournamentStatus } from '../../../../../src/shared/value-objects';
import { createInMemoryWorld, seedPlayers, OWNER_USER_ID, OTHER_USER_ID, type InMemoryWorld } from '../../../../support/in-memory-world';

function buildHandler(world: InMemoryWorld): CreateTournamentCommandHandler {
    return new CreateTournamentCommandHandler(world);
}

function buildCommand(playerIds: number[], overrides: Partial<ConstructorParameters<typeof CreateTournamentCommand>[0]> = {}): CreateTournamentCommand {
    const commandParams = {
        name: 'Spring Cup',
        groups_quantity: 2,
        phases_quantity: 3,
        status: TournamentStatus.Draft,
        players: playerIds.map((playerId) => ({ player_id: playerId })),
        userId: OWNER_USER_ID,
        ...overrides
    };

    return new CreateTournamentCommand(commandParams);
}

describe('CreateTournamentCommandHandler', () => {
    let world: InMemoryWorld;
    let playerIds: number[];

    beforeEach(() => {
        world = createInMemoryWorld();
        playerIds = seedPlayers(world, 5).map((player) => player.id);
    });

    it('creates the tournament owned by the requesting user', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds);

        const tournament = await handler.execute(command);

        expect(tournament).toMatchObject({ name: 'Spring Cup', status: TournamentStatus.Draft, user_id: OWNER_USER_ID });
        expect(world.tournamentRepository.table.all()).toHaveLength(1);
    });

    it('stores the roster', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds);

        const tournament = await handler.execute(command);

        expect(world.tournamentRepository.playerIdsByTournament.get(tournament.id)).toEqual(playerIds);
    });

    it('creates the requested number of groups, numbered from 1', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds, { groups_quantity: 2 });

        const tournament = await handler.execute(command);

        const groups = world.groupRepository.table.where((group) => group.tournament_id === tournament.id);
        expect(groups.map((group) => [group.number, group.name])).toEqual([[1, 'Group 1'], [2, 'Group 2']]);
    });

    it('creates the requested number of phases, all waiting', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds, { phases_quantity: 3 });

        const tournament = await handler.execute(command);

        const phases = world.phaseRepository.table.where((phase) => phase.tournament_id === tournament.id);
        expect(phases.map((phase) => phase.number)).toEqual([1, 2, 3]);
        expect(phases.every((phase) => phase.status === PhaseStatus.Waiting)).toBe(true);
    });

    it('puts every player in exactly one group, with group sizes at most one apart', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds, { groups_quantity: 2 });

        await handler.execute(command);

        const groupedPlayerIds = [...world.groupRepository.playerIdsByGroup.values()];
        const allGroupedPlayerIds = groupedPlayerIds.flat().sort((first, second) => first - second);
        const groupSizes = groupedPlayerIds.map((groupPlayerIds) => groupPlayerIds.length).sort();

        expect(allGroupedPlayerIds).toEqual(playerIds);
        expect(groupSizes).toEqual([2, 3]);
    });

    it('writes TournamentCreated to the outbox in a committed transaction', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds);

        const tournament = await handler.execute(command);

        const committedEvents = world.outboxRepository.committedEvents();
        expect(committedEvents).toHaveLength(1);
        expect(committedEvents[0]).toBeInstanceOf(TournamentCreated);
        expect(committedEvents[0]).toMatchObject({ aggregateId: tournament.id, name: 'Spring Cup' });
    });

    it('rejects an unknown status before writing anything', async () => {
        const handler = buildHandler(world);
        const command = buildCommand(playerIds, { status: 'paused' });

        await expect(handler.execute(command)).rejects.toThrow(ValidationError);

        expect(world.tournamentRepository.table.all()).toHaveLength(0);
        expect(world.transactionManager.committed).toHaveLength(0);
    });

    it('rejects a roster with another user\'s player', async () => {
        const [foreignPlayer] = seedPlayers(world, 1, OTHER_USER_ID);
        const handler = buildHandler(world);
        const command = buildCommand([...playerIds, foreignPlayer.id]);

        await expect(handler.execute(command)).rejects.toThrow(NotFoundError);

        expect(world.tournamentRepository.table.all()).toHaveLength(0);
        expect(world.outboxRepository.committedEvents()).toHaveLength(0);
    });

    it('leaves no event behind when a write inside the transaction fails', async () => {
        jest.spyOn(world.phaseRepository, 'create').mockRejectedValueOnce(new Error('connection lost'));
        const handler = buildHandler(world);
        const command = buildCommand(playerIds);

        await expect(handler.execute(command)).rejects.toThrow('connection lost');

        expect(world.transactionManager.rolledBack).toHaveLength(1);
        expect(world.outboxRepository.committedEvents()).toHaveLength(0);
    });
});
