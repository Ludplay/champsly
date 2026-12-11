import { accumulateStandings, mergeGroupStandings, type StandingsMatchResult } from '../../../../src/shared/services/group-standings.service';
import type { GroupWithPlayers } from '../../../../src/shared/repositories/group.types';
import type { GroupStandingRecord } from '../../../../src/shared/repositories/group-standings.types';

const CREATED_AT = new Date('2026-10-01T00:00:00.000Z');

function buildPlayer(id: number, name: string): GroupWithPlayers['Players'][number] {
    return { id, name, extra: null, user_id: 1, created_at: CREATED_AT, updated_at: CREATED_AT };
}

function buildGroupWithPlayers(id: number, players: GroupWithPlayers['Players']): GroupWithPlayers {
    return { id, tournament_id: 1, name: `Group ${id}`, number: id, created_at: CREATED_AT, updated_at: CREATED_AT, Players: players };
}

function buildStanding(groupId: number, playerId: number, wins: number, points: number): GroupStandingRecord {
    return { group_id: groupId, player_id: playerId, wins, points, matches_played: wins, updated_at: CREATED_AT };
}

describe('accumulateStandings()', () => {
    it('is empty without results', () => {
        expect(accumulateStandings([])).toEqual([]);
    });

    it('counts points, wins and matches played for both players', () => {
        const results: StandingsMatchResult[] = [
            { player1Id: 1, player2Id: 2, player1Score: 30, player2Score: 21, winnerPlayerId: 1 }
        ];

        const standings = accumulateStandings(results);

        expect(standings).toEqual([
            { playerId: 1, wins: 1, points: 30, matchesPlayed: 1 },
            { playerId: 2, wins: 0, points: 21, matchesPlayed: 1 }
        ]);
    });

    it('adds up several results per player', () => {
        const results: StandingsMatchResult[] = [
            { player1Id: 1, player2Id: 2, player1Score: 30, player2Score: 21, winnerPlayerId: 1 },
            { player1Id: 3, player2Id: 1, player1Score: 30, player2Score: 10, winnerPlayerId: 3 },
            { player1Id: 2, player2Id: 3, player1Score: 30, player2Score: 29, winnerPlayerId: 2 }
        ];

        const standings = accumulateStandings(results);

        expect(standings).toEqual([
            { playerId: 1, wins: 1, points: 40, matchesPlayed: 2 },
            { playerId: 2, wins: 1, points: 51, matchesPlayed: 2 },
            { playerId: 3, wins: 1, points: 59, matchesPlayed: 2 }
        ]);
    });

    it('gives no win to either player on a draw', () => {
        const results: StandingsMatchResult[] = [
            { player1Id: 1, player2Id: 2, player1Score: 15, player2Score: 15, winnerPlayerId: null }
        ];

        const standings = accumulateStandings(results);

        expect(standings.map((standing) => standing.wins)).toEqual([0, 0]);
        expect(standings.map((standing) => standing.matchesPlayed)).toEqual([1, 1]);
    });

    it('returns standings sorted by player id', () => {
        const results: StandingsMatchResult[] = [
            { player1Id: 9, player2Id: 4, player1Score: 1, player2Score: 0, winnerPlayerId: 9 }
        ];

        const standings = accumulateStandings(results);

        expect(standings.map((standing) => standing.playerId)).toEqual([4, 9]);
    });

    it('gives the same standings in any result order', () => {
        const results: StandingsMatchResult[] = [
            { player1Id: 1, player2Id: 2, player1Score: 30, player2Score: 21, winnerPlayerId: 1 },
            { player1Id: 2, player2Id: 3, player1Score: 30, player2Score: 29, winnerPlayerId: 2 }
        ];
        const reversedResults = [...results].reverse();

        expect(accumulateStandings(reversedResults)).toEqual(accumulateStandings(results));
    });
});

describe('mergeGroupStandings()', () => {
    it('attaches each player\'s stored wins and points', () => {
        const groups = [buildGroupWithPlayers(10, [buildPlayer(1, 'Ana'), buildPlayer(2, 'Bia')])];
        const standings = [buildStanding(10, 1, 2, 60), buildStanding(10, 2, 1, 45)];

        const [group] = mergeGroupStandings(groups, standings);

        expect(group.Players.map(({ id, wins, points }) => ({ id, wins, points }))).toEqual([
            { id: 1, wins: 2, points: 60 },
            { id: 2, wins: 1, points: 45 }
        ]);
    });

    it('shows zeros for a player without a stored standing', () => {
        const groups = [buildGroupWithPlayers(10, [buildPlayer(1, 'Ana')])];

        const [group] = mergeGroupStandings(groups, []);

        expect(group.Players[0]).toMatchObject({ id: 1, wins: 0, points: 0 });
    });

    it('matches standings by group as well as player', () => {
        const groups = [
            buildGroupWithPlayers(10, [buildPlayer(1, 'Ana')]),
            buildGroupWithPlayers(20, [buildPlayer(1, 'Ana')])
        ];
        const standings = [buildStanding(20, 1, 3, 90)];

        const [firstGroup, secondGroup] = mergeGroupStandings(groups, standings);

        expect(firstGroup.Players[0]).toMatchObject({ wins: 0, points: 0 });
        expect(secondGroup.Players[0]).toMatchObject({ wins: 3, points: 90 });
    });

    it('keeps the group\'s own fields', () => {
        const groups = [buildGroupWithPlayers(10, [])];

        const [group] = mergeGroupStandings(groups, []);

        expect(group).toMatchObject({ id: 10, tournament_id: 1, name: 'Group 10', Players: [] });
    });
});
