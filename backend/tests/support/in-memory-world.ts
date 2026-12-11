import TournamentOwnershipService from '../../src/shared/services/tournament-ownership.service';
import PlayerOwnershipService from '../../src/shared/services/player-ownership.service';
import { FakeTransactionManager } from '../fakes/fake-transaction-manager';
import { InMemoryOutboxRepository } from '../fakes/in-memory-outbox.rep';
import { InMemoryTournamentRepository } from '../fakes/in-memory-tournament.rep';
import { InMemoryPlayerRepository } from '../fakes/in-memory-player.rep';
import { InMemoryGroupRepository } from '../fakes/in-memory-group.rep';
import { InMemoryPhaseRepository } from '../fakes/in-memory-phase.rep';
import { InMemoryMatchRepository } from '../fakes/in-memory-match.rep';
import { TournamentStatus, PhaseStatus, MatchStatus } from '../../src/shared/value-objects';
import type { Tournament, Phase, Match, Player } from './offline-models';

export const OWNER_USER_ID = 1;
export const OTHER_USER_ID = 2;

// Every fake repository plus the real services built on top of them, sharing one transaction manager.
export function createInMemoryWorld() {
    const transactionManager = new FakeTransactionManager();
    const outboxRepository = new InMemoryOutboxRepository(transactionManager);
    const tournamentRepository = new InMemoryTournamentRepository();
    const playerRepository = new InMemoryPlayerRepository();
    const groupRepository = new InMemoryGroupRepository(playerRepository);
    const phaseRepository = new InMemoryPhaseRepository();
    const matchRepository = new InMemoryMatchRepository();

    const tournamentOwnershipService = new TournamentOwnershipService({
        tournamentRepository,
        groupRepository,
        phaseRepository,
        matchRepository
    });
    const playerOwnershipService = new PlayerOwnershipService({ playerRepository });

    return {
        transactionManager,
        outboxRepository,
        tournamentRepository,
        playerRepository,
        groupRepository,
        phaseRepository,
        matchRepository,
        tournamentOwnershipService,
        playerOwnershipService
    };
}

export type InMemoryWorld = ReturnType<typeof createInMemoryWorld>;

export function seedPlayers(world: InMemoryWorld, count: number, userId: number = OWNER_USER_ID): Player[] {
    const players: Player[] = [];

    for (let index = 1; index <= count; index++) {
        const playerRecord = { name: `Player ${index}`, user_id: userId };
        const player = world.playerRepository.table.insert(playerRecord);

        players.push(player);
    }

    return players;
}

export interface SeededMatch {
    tournament: Tournament;
    phase: Phase;
    match: Match;
}

// A tournament owned by OWNER_USER_ID with one waiting groups-phase match between two of the owner's players.
export function seedTournamentWithMatch(world: InMemoryWorld): SeededMatch {
    const [player1, player2] = seedPlayers(world, 2);

    const tournamentRecord = {
        name: 'Spring Cup',
        groups_quantity: 1,
        phases_quantity: 1,
        status: TournamentStatus.Active,
        user_id: OWNER_USER_ID
    };
    const tournament = world.tournamentRepository.table.insert(tournamentRecord);

    const phaseRecord = { tournament_id: tournament.id, name: 'Phase 1', number: 1, status: PhaseStatus.InProgress };
    const phase = world.phaseRepository.table.insert(phaseRecord);

    const matchRecord = {
        phase_id: phase.id,
        group_id: 100,
        round_number: 1,
        player1_id: player1.id,
        player2_id: player2.id,
        status: MatchStatus.Waiting,
        winner_player_id: null,
        player1_score: 0,
        player2_score: 0
    };
    const match = world.matchRepository.table.insert(matchRecord);

    return { tournament, phase, match };
}
