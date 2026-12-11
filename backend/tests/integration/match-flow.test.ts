import { db } from '../../src/infra/db/models';
import { MatchStatus } from '../../src/shared/value-objects';
import type { MatchRoundDTO, TournamentMatchesDTO } from '../../src/application/dtos/tournament-matches.dto';
import { api, bearer, buildTournamentInput, createPlayers, createTournament, registerUser, type OutboxEnvelope, type RegisteredUser } from './support/api';

const GROUP_SIZE = 4;
const ROUND_ROBIN_MATCH_COUNT = (GROUP_SIZE * (GROUP_SIZE - 1)) / 2;

// Not async: callers chain supertest's .expect() on the returned request.
function generateMatches(user: RegisteredUser, tournamentId: number) {
    const generateBody = { id: tournamentId };

    return api.post('/api/v1/tournament/generate-groups-matches').set('Authorization', bearer(user.accessToken)).send(generateBody);
}

async function getTournamentMatches(user: RegisteredUser, tournamentId: number): Promise<TournamentMatchesDTO> {
    const response = await api.get(`/api/v1/tournament/${tournamentId}/matchs`).set('Authorization', bearer(user.accessToken)).expect(200);

    return response.body;
}

function allMatches(tournamentMatches: TournamentMatchesDTO): MatchRoundDTO[] {
    return tournamentMatches.phases.flatMap((phase) => Object.values(phase.round_numbers).flat());
}

describe('match flow: create tournament → generate matches → record result', () => {
    let owner: RegisteredUser;
    let otherUser: RegisteredUser;
    let tournamentId: number;

    beforeEach(async () => {
        owner = await registerUser();
        otherUser = await registerUser();
        const playerIds = await createPlayers(owner, GROUP_SIZE);
        const input = buildTournamentInput(playerIds, { groups_quantity: 1, phases_quantity: 2 });
        const tournament = await createTournament(owner, input);

        tournamentId = tournament.id;
    });

    it('generates a full round-robin in the first phase', async () => {
        await generateMatches(owner, tournamentId).expect(200);

        const firstPhase = await db.Phase.findOne({ where: { tournament_id: tournamentId, number: 1 } });
        const storedMatches = await db.Match.findAll({ where: { phase_id: firstPhase!.id } });
        const tournamentMatches = await getTournamentMatches(owner, tournamentId);

        expect(storedMatches).toHaveLength(ROUND_ROBIN_MATCH_COUNT);
        expect(storedMatches.every((match) => match.status === MatchStatus.Waiting)).toBe(true);
        expect(allMatches(tournamentMatches)).toHaveLength(ROUND_ROBIN_MATCH_COUNT);
        expect(allMatches(tournamentMatches)[0].player1_name).toEqual(expect.stringMatching(/^Player \d$/));
    });

    it('does not duplicate matches when generated twice', async () => {
        await generateMatches(owner, tournamentId).expect(200);
        await generateMatches(owner, tournamentId).expect(200);

        const tournamentMatches = await getTournamentMatches(owner, tournamentId);
        expect(allMatches(tournamentMatches)).toHaveLength(ROUND_ROBIN_MATCH_COUNT);
    });

    it('forbids another user from generating matches', async () => {
        await generateMatches(otherUser, tournamentId).expect(403);
    });

    describe('recording a result', () => {
        let match: MatchRoundDTO;

        beforeEach(async () => {
            await generateMatches(owner, tournamentId).expect(200);
            const tournamentMatches = await getTournamentMatches(owner, tournamentId);

            [match] = allMatches(tournamentMatches);
        });

        it('stores the scores, the winner and the finished status', async () => {
            const resultBody = { player1_score: 12, player2_score: 30 };

            await api.put(`/api/v1/match/${match.id}`).set('Authorization', bearer(owner.accessToken)).send(resultBody).expect(200);

            const storedMatch = await db.Match.findByPk(match.id);
            expect(storedMatch).toMatchObject({
                player1_score: 12,
                player2_score: 30,
                winner_player_id: match.player2_id,
                status: MatchStatus.Finished
            });
        });

        it('writes a MatchResultRecorded outbox row with the result', async () => {
            const resultBody = { player1_score: 30, player2_score: 21 };

            await api.put(`/api/v1/match/${match.id}`).set('Authorization', bearer(owner.accessToken)).send(resultBody).expect(200);

            const outboxRows = await db.OutboxMessage.findAll({ where: { event_type: 'MatchResultRecorded' } });
            const matchOutboxRows = outboxRows.filter((row) => (row.payload as OutboxEnvelope).payload.aggregateId === match.id);
            expect(matchOutboxRows).toHaveLength(1);
            expect(matchOutboxRows[0].topic).toBe('match.result-recorded');
            expect(matchOutboxRows[0].message_key).toBe(String(match.phase_id));
            expect((matchOutboxRows[0].payload as OutboxEnvelope).payload).toMatchObject({
                tournamentId,
                phaseId: match.phase_id,
                player1Score: 30,
                player2Score: 21,
                winnerPlayerId: match.player1_id
            });
        });

        it('rejects a negative score without changing the match', async () => {
            const resultBody = { player1_score: -1, player2_score: 30 };

            await api.put(`/api/v1/match/${match.id}`).set('Authorization', bearer(owner.accessToken)).send(resultBody).expect(400);

            const storedMatch = await db.Match.findByPk(match.id);
            expect(storedMatch!.status).toBe(MatchStatus.Waiting);
        });

        it('forbids another user from recording a result', async () => {
            const resultBody = { player1_score: 30, player2_score: 0 };

            await api.put(`/api/v1/match/${match.id}`).set('Authorization', bearer(otherUser.accessToken)).send(resultBody).expect(403);

            const storedMatch = await db.Match.findByPk(match.id);
            expect(storedMatch!.status).toBe(MatchStatus.Waiting);
        });
    });
});
