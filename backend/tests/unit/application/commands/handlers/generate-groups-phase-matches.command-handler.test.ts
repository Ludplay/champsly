import pino from 'pino';
import GenerateGroupsPhaseMatchesCommandHandler from '../../../../../src/application/commands/handlers/generate-groups-phase-matches.command-handler';
import { GenerateGroupsPhaseMatchesCommand } from '../../../../../src/application/commands/generate-groups-phase-matches.command';
import { ForbiddenError } from '../../../../../src/shared/errors';
import { MatchStatus, PhaseStatus, TournamentStatus } from '../../../../../src/shared/value-objects';
import { createInMemoryWorld, seedPlayers, OWNER_USER_ID, OTHER_USER_ID, type InMemoryWorld } from '../../../../support/in-memory-world';
import type { Match, Phase, Tournament } from '../../../../support/offline-models';

const silentLogger = pino({ level: 'silent' });

function buildHandler(world: InMemoryWorld): GenerateGroupsPhaseMatchesCommandHandler {
    const dependencies = { ...world, logger: silentLogger };

    return new GenerateGroupsPhaseMatchesCommandHandler(dependencies);
}

interface SeededTournament {
    tournament: Tournament;
    groupsPhase: Phase;
}

function seedTournament(world: InMemoryWorld): SeededTournament {
    const tournamentRecord = {
        name: 'Spring Cup',
        groups_quantity: 1,
        phases_quantity: 2,
        status: TournamentStatus.Active,
        user_id: OWNER_USER_ID
    };
    const tournament = world.tournamentRepository.table.insert(tournamentRecord);

    const knockoutPhaseRecord = { tournament_id: tournament.id, name: 'Phase 2', number: 2, status: PhaseStatus.Waiting };
    const groupsPhaseRecord = { tournament_id: tournament.id, name: 'Phase 1', number: 1, status: PhaseStatus.Waiting };
    world.phaseRepository.table.insert(knockoutPhaseRecord);
    const groupsPhase = world.phaseRepository.table.insert(groupsPhaseRecord);

    return { tournament, groupsPhase };
}

function seedGroup(world: InMemoryWorld, tournamentId: number, groupNumber: number, playerCount: number): number[] {
    const groupRecord = { tournament_id: tournamentId, name: `Group ${groupNumber}`, number: groupNumber };
    const group = world.groupRepository.table.insert(groupRecord);
    const playerIds = seedPlayers(world, playerCount).map((player) => player.id);
    world.groupRepository.playerIdsByGroup.set(group.id, playerIds);

    return playerIds;
}

function pairKey(match: Match): string {
    const [lowerId, higherId] = [match.player1_id, match.player2_id].sort((first, second) => first - second);

    return `${lowerId}-${higherId}`;
}

function allPairKeys(playerIds: number[]): string[] {
    const keys: string[] = [];

    for (let first = 0; first < playerIds.length; first++) {
        for (let second = first + 1; second < playerIds.length; second++) {
            keys.push(`${playerIds[first]}-${playerIds[second]}`);
        }
    }

    return keys;
}

describe('GenerateGroupsPhaseMatchesCommandHandler', () => {
    let world: InMemoryWorld;
    let seeded: SeededTournament;

    beforeEach(() => {
        world = createInMemoryWorld();
        seeded = seedTournament(world);
    });

    describe.each([2, 3, 4, 5, 6, 7, 8])('round-robin with %i players', (playerCount) => {
        let playerIds: number[];
        let matches: Match[];

        beforeEach(async () => {
            playerIds = seedGroup(world, seeded.tournament.id, 1, playerCount);
            const handler = buildHandler(world);
            const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OWNER_USER_ID });

            await handler.execute(command);

            matches = world.matchRepository.table.all();
        });

        it('pairs every two players exactly once', () => {
            const pairKeys = matches.map(pairKey).sort();
            const expectedPairKeys = allPairKeys(playerIds).sort();

            expect(pairKeys).toEqual(expectedPairKeys);
        });

        it('never schedules a player twice in the same round', () => {
            const rounds = new Set(matches.map((match) => match.round_number));

            rounds.forEach((round) => {
                const roundPlayerIds = matches
                    .filter((match) => match.round_number === round)
                    .flatMap((match) => [match.player1_id, match.player2_id]);

                expect(new Set(roundPlayerIds).size).toBe(roundPlayerIds.length);
            });
        });

        it('uses n-1 rounds for an even group and n rounds for an odd one', () => {
            const isEven = playerCount % 2 === 0;
            const expectedRounds = isEven ? playerCount - 1 : playerCount;

            const rounds = [...new Set(matches.map((match) => match.round_number))].sort((first, second) => first - second);
            const expectedRoundNumbers = Array.from({ length: expectedRounds }, (_, index) => index + 1);

            expect(rounds).toEqual(expectedRoundNumbers);
        });

        it('creates waiting matches in the groups phase', () => {
            const allInGroupsPhase = matches.every((match) => match.phase_id === seeded.groupsPhase.id);
            const allWaiting = matches.every((match) => match.status === MatchStatus.Waiting);

            expect(allInGroupsPhase).toBe(true);
            expect(allWaiting).toBe(true);
        });
    });

    it('keeps each group\'s matches inside that group', async () => {
        const firstGroupPlayerIds = seedGroup(world, seeded.tournament.id, 1, 4);
        const secondGroupPlayerIds = seedGroup(world, seeded.tournament.id, 2, 3);
        const handler = buildHandler(world);
        const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OWNER_USER_ID });

        await handler.execute(command);

        const matches = world.matchRepository.table.all();
        const crossGroupMatches = matches.filter((match) => {
            const player1InFirst = firstGroupPlayerIds.includes(match.player1_id);
            const player2InFirst = firstGroupPlayerIds.includes(match.player2_id);

            return player1InFirst !== player2InFirst;
        });
        const secondGroupMatches = matches.filter((match) => secondGroupPlayerIds.includes(match.player1_id));

        expect(matches).toHaveLength(6 + 3);
        expect(crossGroupMatches).toHaveLength(0);
        expect(new Set(secondGroupMatches.map((match) => match.group_id)).size).toBe(1);
    });

    it('creates no matches for a group with a single player', async () => {
        seedGroup(world, seeded.tournament.id, 1, 1);
        const handler = buildHandler(world);
        const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OWNER_USER_ID });

        await handler.execute(command);

        expect(world.matchRepository.table.all()).toHaveLength(0);
    });

    it('does not generate twice for the same phase', async () => {
        seedGroup(world, seeded.tournament.id, 1, 4);
        const handler = buildHandler(world);
        const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OWNER_USER_ID });

        await handler.execute(command);
        await handler.execute(command);

        expect(world.matchRepository.table.all()).toHaveLength(6);
    });

    it('rejects another user\'s tournament', async () => {
        seedGroup(world, seeded.tournament.id, 1, 4);
        const handler = buildHandler(world);
        const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OTHER_USER_ID });

        await expect(handler.execute(command)).rejects.toThrow(ForbiddenError);

        expect(world.matchRepository.table.all()).toHaveLength(0);
    });

    // Current behaviour: failures after the ownership check are returned, not thrown.
    it('resolves with the error when the tournament has no phases', async () => {
        world.phaseRepository.table.all().forEach((phase) => world.phaseRepository.table.remove(phase.id));
        const handler = buildHandler(world);
        const command = new GenerateGroupsPhaseMatchesCommand({ tournamentId: seeded.tournament.id, userId: OWNER_USER_ID });

        const result = await handler.execute(command);

        expect(result).toBeInstanceOf(Error);
        expect(world.matchRepository.table.all()).toHaveLength(0);
    });
});
