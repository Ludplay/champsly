import UpdateMatchCommandHandler from '../../../../../src/application/commands/handlers/update-match.command-handler';
import { UpdateMatchCommand } from '../../../../../src/application/commands/update-match.command';
import { MatchResultRecorded } from '../../../../../src/shared/events';
import { ForbiddenError, NotFoundError } from '../../../../../src/shared/errors';
import { MatchStatus } from '../../../../../src/shared/value-objects';
import { createInMemoryWorld, seedPlayers, seedTournamentWithMatch, OWNER_USER_ID, OTHER_USER_ID, type InMemoryWorld, type SeededMatch } from '../../../../support/in-memory-world';

const UNKNOWN_MATCH_ID = 999;

function buildHandler(world: InMemoryWorld): UpdateMatchCommandHandler {
    return new UpdateMatchCommandHandler(world);
}

describe('UpdateMatchCommandHandler', () => {
    let world: InMemoryWorld;
    let seeded: SeededMatch;

    beforeEach(() => {
        world = createInMemoryWorld();
        seeded = seedTournamentWithMatch(world);
    });

    describe('recording a result', () => {
        it('stores the scores, the winner and the finished status', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player1_score: 30, player2_score: 21 }, userId: OWNER_USER_ID });

            const updatedMatch = await handler.execute(command);

            expect(updatedMatch).toMatchObject({
                player1_score: 30,
                player2_score: 21,
                winner_player_id: seeded.match.player1_id,
                status: MatchStatus.Finished
            });
        });

        it('leaves no winner on a draw', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player1_score: 15, player2_score: 15 }, userId: OWNER_USER_ID });

            const updatedMatch = await handler.execute(command);

            expect(updatedMatch.winner_player_id).toBeNull();
            expect(updatedMatch.status).toBe(MatchStatus.Finished);
        });

        it('writes MatchResultRecorded with the match context to the outbox', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player1_score: 12, player2_score: 30 }, userId: OWNER_USER_ID });

            await handler.execute(command);

            const committedEvents = world.outboxRepository.committedEvents();
            expect(committedEvents).toHaveLength(1);
            expect(committedEvents[0]).toBeInstanceOf(MatchResultRecorded);
            expect(committedEvents[0]).toMatchObject({
                aggregateId: seeded.match.id,
                tournamentId: seeded.tournament.id,
                phaseId: seeded.phase.id,
                groupId: seeded.match.group_id,
                player1Id: seeded.match.player1_id,
                player2Id: seeded.match.player2_id,
                player1Score: 12,
                player2Score: 30,
                winnerPlayerId: seeded.match.player2_id
            });
        });

        it('ignores a winner sent by the client', async () => {
            const handler = buildHandler(world);
            const changes = { player1_score: 30, player2_score: 21, winner_player_id: seeded.match.player2_id };
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes, userId: OWNER_USER_ID });

            const updatedMatch = await handler.execute(command);

            expect(updatedMatch.winner_player_id).toBe(seeded.match.player1_id);
        });
    });

    describe('a plain update', () => {
        it('changes the fields without writing an event', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { round_number: 2 }, userId: OWNER_USER_ID });

            const updatedMatch = await handler.execute(command);

            expect(updatedMatch.round_number).toBe(2);
            expect(world.outboxRepository.committedEvents()).toHaveLength(0);
        });

        it('treats a single score as a plain update', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player1_score: 30 }, userId: OWNER_USER_ID });

            const updatedMatch = await handler.execute(command);

            expect(updatedMatch.status).toBe(MatchStatus.Waiting);
            expect(world.outboxRepository.committedEvents()).toHaveLength(0);
        });
    });

    describe('access', () => {
        it('rejects an unknown match', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: UNKNOWN_MATCH_ID, changes: { round_number: 2 }, userId: OWNER_USER_ID });

            await expect(handler.execute(command)).rejects.toThrow(NotFoundError);
        });

        it('rejects a match from another user\'s tournament', async () => {
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player1_score: 30, player2_score: 21 }, userId: OTHER_USER_ID });

            await expect(handler.execute(command)).rejects.toThrow(ForbiddenError);

            expect(seeded.match.status).toBe(MatchStatus.Waiting);
            expect(world.outboxRepository.committedEvents()).toHaveLength(0);
        });

        it('rejects swapping in another user\'s player', async () => {
            const [foreignPlayer] = seedPlayers(world, 1, OTHER_USER_ID);
            const handler = buildHandler(world);
            const command = new UpdateMatchCommand({ id: seeded.match.id, changes: { player2_id: foreignPlayer.id }, userId: OWNER_USER_ID });

            await expect(handler.execute(command)).rejects.toThrow(NotFoundError);

            expect(seeded.match.player2_id).not.toBe(foreignPlayer.id);
        });
    });
});
