import DeleteMatchCommandHandler from '../../../../../src/application/commands/handlers/delete-match.command-handler';
import { DeleteMatchCommand } from '../../../../../src/application/commands/delete-match.command';
import { MatchDeleted } from '../../../../../src/shared/events';
import { ForbiddenError, NotFoundError } from '../../../../../src/shared/errors';
import { createInMemoryWorld, seedTournamentWithMatch, OWNER_USER_ID, OTHER_USER_ID, type InMemoryWorld, type SeededMatch } from '../../../../support/in-memory-world';

const UNKNOWN_MATCH_ID = 999;

function buildHandler(world: InMemoryWorld): DeleteMatchCommandHandler {
    return new DeleteMatchCommandHandler(world);
}

describe('DeleteMatchCommandHandler', () => {
    let world: InMemoryWorld;
    let seeded: SeededMatch;

    beforeEach(() => {
        world = createInMemoryWorld();
        seeded = seedTournamentWithMatch(world);
    });

    it('deletes the match', async () => {
        const handler = buildHandler(world);
        const command = new DeleteMatchCommand({ id: seeded.match.id, userId: OWNER_USER_ID });

        const deletedCount = await handler.execute(command);

        expect(deletedCount).toBe(1);
        expect(world.matchRepository.table.findById(seeded.match.id)).toBeNull();
    });

    it('writes MatchDeleted with the context captured before the delete', async () => {
        const handler = buildHandler(world);
        const command = new DeleteMatchCommand({ id: seeded.match.id, userId: OWNER_USER_ID });

        await handler.execute(command);

        const committedEvents = world.outboxRepository.committedEvents();
        expect(committedEvents).toHaveLength(1);
        expect(committedEvents[0]).toBeInstanceOf(MatchDeleted);
        expect(committedEvents[0]).toMatchObject({
            aggregateId: seeded.match.id,
            tournamentId: seeded.tournament.id,
            phaseId: seeded.phase.id,
            groupId: seeded.match.group_id,
            player1Id: seeded.match.player1_id,
            player2Id: seeded.match.player2_id
        });
    });

    it('rejects an unknown match', async () => {
        const handler = buildHandler(world);
        const command = new DeleteMatchCommand({ id: UNKNOWN_MATCH_ID, userId: OWNER_USER_ID });

        await expect(handler.execute(command)).rejects.toThrow(NotFoundError);
    });

    it('rejects a match from another user\'s tournament and keeps it', async () => {
        const handler = buildHandler(world);
        const command = new DeleteMatchCommand({ id: seeded.match.id, userId: OTHER_USER_ID });

        await expect(handler.execute(command)).rejects.toThrow(ForbiddenError);

        expect(world.matchRepository.table.findById(seeded.match.id)).not.toBeNull();
        expect(world.outboxRepository.committedEvents()).toHaveLength(0);
    });

    it('writes no event when the delete fails', async () => {
        jest.spyOn(world.matchRepository, 'delete').mockRejectedValueOnce(new Error('connection lost'));
        const handler = buildHandler(world);
        const command = new DeleteMatchCommand({ id: seeded.match.id, userId: OWNER_USER_ID });

        await expect(handler.execute(command)).rejects.toThrow('connection lost');

        expect(world.transactionManager.rolledBack).toHaveLength(1);
        expect(world.outboxRepository.committedEvents()).toHaveLength(0);
    });
});
