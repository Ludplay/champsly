import type { InferCreationAttributes } from 'sequelize';
import { Tournament, Match, Group } from './offline-models';
import { MatchStatus, TournamentStatus } from '../../src/shared/value-objects';

export function buildTournament(overrides: Partial<InferCreationAttributes<Tournament>> = {}): Tournament {
    const attributes = {
        id: 1,
        name: 'Spring Cup',
        groups_quantity: 2,
        phases_quantity: 2,
        status: TournamentStatus.Draft,
        ...overrides
    };

    return Tournament.build(attributes);
}

export function buildMatch(overrides: Partial<InferCreationAttributes<Match>> = {}): Match {
    const attributes = {
        id: 1,
        phase_id: 10,
        group_id: 100,
        round_number: 1,
        player1_id: 7,
        player2_id: 8,
        status: MatchStatus.Waiting,
        winner_player_id: null,
        player1_score: 0,
        player2_score: 0,
        ...overrides
    };

    return Match.build(attributes);
}

export function buildGroup(overrides: Partial<InferCreationAttributes<Group>> = {}): Group {
    const attributes = {
        id: 100,
        tournament_id: 1,
        name: 'Group A',
        number: 1,
        ...overrides
    };

    return Group.build(attributes);
}
