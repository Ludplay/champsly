import { db } from '../../src/infra/db/models';
import { PhaseStatus, TournamentStatus } from '../../src/shared/value-objects';
import { api, bearer, buildTournamentInput, createPlayers, createTournament, registerUser, type OutboxEnvelope, type RegisteredUser } from './support/api';

describe('tournaments', () => {
    let owner: RegisteredUser;
    let otherUser: RegisteredUser;
    let playerIds: number[];

    beforeAll(async () => {
        owner = await registerUser();
        otherUser = await registerUser();
        playerIds = await createPlayers(owner, 5);
    });

    describe('POST /api/v1/tournament', () => {
        it('stores the tournament with its roster, groups and phases', async () => {
            const input = buildTournamentInput(playerIds, { groups_quantity: 2, phases_quantity: 3 });

            const tournament = await createTournament(owner, input);

            const storedTournament = await db.Tournament.findByPk(tournament.id, { include: ['Players'] });
            const groups = await db.Group.findAll({ where: { tournament_id: tournament.id }, include: ['Players'] });
            const phases = await db.Phase.findAll({ where: { tournament_id: tournament.id }, order: [['number', 'ASC']] });
            const groupedPlayerIds = groups.flatMap((group) => group.Players!.map((player) => player.id)).sort((first, second) => first - second);

            expect(storedTournament).toMatchObject({ name: 'Spring Cup', status: TournamentStatus.Draft, user_id: owner.id });
            expect(storedTournament!.Players!.map((player) => player.id).sort((first, second) => first - second)).toEqual(playerIds);
            expect(groups).toHaveLength(2);
            expect(groupedPlayerIds).toEqual(playerIds);
            expect(phases.map((phase) => [phase.number, phase.status])).toEqual([
                [1, PhaseStatus.Waiting],
                [2, PhaseStatus.Waiting],
                [3, PhaseStatus.Waiting]
            ]);
        });

        it('writes a TournamentCreated outbox row', async () => {
            const input = buildTournamentInput(playerIds);

            const tournament = await createTournament(owner, input);

            const outboxRow = await db.OutboxMessage.findOne({ where: { event_type: 'TournamentCreated', message_key: String(tournament.id) } });
            const envelope = outboxRow!.payload as OutboxEnvelope;
            expect(outboxRow!.topic).toBe('tournament.created');
            expect(envelope.payload).toMatchObject({ aggregateId: tournament.id, name: 'Spring Cup' });
        });

        it('rejects a roster with another user\'s player and stores nothing', async () => {
            const [foreignPlayerId] = await createPlayers(otherUser, 1);
            const input = buildTournamentInput([...playerIds, foreignPlayerId], { name: 'Foreign roster' });

            await api.post('/api/v1/tournament').set('Authorization', bearer(owner.accessToken)).send(input).expect(404);

            const storedTournaments = await db.Tournament.findAll({ where: { name: 'Foreign roster' } });
            expect(storedTournaments).toHaveLength(0);
        });

        it.each([
            ['no players', { players: [] }],
            ['zero groups', { groups_quantity: 0 }],
            ['an empty name', { name: '  ' }]
        ])('rejects a body with %s', async (_, overrides) => {
            const input = buildTournamentInput(playerIds, overrides);

            await api.post('/api/v1/tournament').set('Authorization', bearer(owner.accessToken)).send(input).expect(400);
        });

        it('rejects an unknown status', async () => {
            const input = buildTournamentInput(playerIds, { status: 'paused' });

            await api.post('/api/v1/tournament').set('Authorization', bearer(owner.accessToken)).send(input).expect(400);
        });
    });

    describe('reading and changing', () => {
        let tournamentId: number;

        beforeEach(async () => {
            const input = buildTournamentInput(playerIds);
            const tournament = await createTournament(owner, input);

            tournamentId = tournament.id;
        });

        it('returns the owner\'s tournament', async () => {
            const response = await api.get(`/api/v1/tournament/${tournamentId}`).set('Authorization', bearer(owner.accessToken)).expect(200);

            expect(response.body).toMatchObject({ id: tournamentId, name: 'Spring Cup' });
        });

        it('lists only the user\'s own tournaments', async () => {
            const ownerResponse = await api.get('/api/v1/get-tournaments').set('Authorization', bearer(owner.accessToken)).expect(200);
            const otherResponse = await api.get('/api/v1/get-tournaments').set('Authorization', bearer(otherUser.accessToken)).expect(200);

            const ownerTournamentIds = ownerResponse.body.map((tournament: { id: number }) => tournament.id);
            const otherTournamentIds = otherResponse.body.map((tournament: { id: number }) => tournament.id);
            expect(ownerTournamentIds).toContain(tournamentId);
            expect(otherTournamentIds).not.toContain(tournamentId);
        });

        it('updates the tournament', async () => {
            const changes = { name: 'Autumn Cup' };

            await api.put(`/api/v1/tournament/${tournamentId}`).set('Authorization', bearer(owner.accessToken)).send(changes).expect(200);

            const storedTournament = await db.Tournament.findByPk(tournamentId);
            expect(storedTournament!.name).toBe('Autumn Cup');
        });

        it('forbids another user from reading, updating or deleting it', async () => {
            const changes = { name: 'Hijacked' };

            await api.get(`/api/v1/tournament/${tournamentId}`).set('Authorization', bearer(otherUser.accessToken)).expect(403);
            await api.put(`/api/v1/tournament/${tournamentId}`).set('Authorization', bearer(otherUser.accessToken)).send(changes).expect(403);
            await api.delete(`/api/v1/tournament/${tournamentId}`).set('Authorization', bearer(otherUser.accessToken)).expect(403);

            const storedTournament = await db.Tournament.findByPk(tournamentId);
            expect(storedTournament!.name).toBe('Spring Cup');
        });

        it('returns 404 for an unknown tournament', async () => {
            await api.get('/api/v1/tournament/999999').set('Authorization', bearer(owner.accessToken)).expect(404);
        });
    });
});
