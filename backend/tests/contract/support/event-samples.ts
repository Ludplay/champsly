import {
    DomainEvent,
    TournamentCreated,
    MatchResultRecorded,
    MatchDeleted,
    PhaseCompleted,
    UserRegistered,
    GroupStandingsUpdated
} from '../../../src/shared/events';
import type { EventClass } from '../../../src/shared/events/event-bus.types';

const EVENT_ID = '3f1c2a4e-0b5d-4c6e-8f7a-9b0c1d2e3f40';
const OCCURRED_ON = '2026-10-05T12:00:00.000Z';

export interface EventSample {
    topic: string;
    eventClass: EventClass<DomainEvent>;
    // Producer side: events the application builds, edge cases (nulls, empty lists) included.
    buildEvents: () => DomainEvent[];
    // Consumer side: a message as it would arrive from the broker.
    message: {
        schemaVersion: number;
        eventType: string;
        payload: Record<string, unknown>;
    };
}

const matchContext = { matchId: 40, tournamentId: 1, phaseId: 10, groupId: 100, player1Id: 7, player2Id: 8 };

export const EVENT_SAMPLES: EventSample[] = [
    {
        topic: 'tournament.created',
        eventClass: TournamentCreated,
        buildEvents: () => [new TournamentCreated(1, 'Spring Cup')],
        message: {
            schemaVersion: 1,
            eventType: 'TournamentCreated',
            payload: { eventId: EVENT_ID, occurredOn: OCCURRED_ON, aggregateId: 1, name: 'Spring Cup' }
        }
    },
    {
        topic: 'match.result-recorded',
        eventClass: MatchResultRecorded,
        buildEvents: () => [
            new MatchResultRecorded({ ...matchContext, player1Score: 30, player2Score: 21, winnerPlayerId: 7 }),
            new MatchResultRecorded({ ...matchContext, groupId: null, player1Score: 15, player2Score: 15, winnerPlayerId: null })
        ],
        message: {
            schemaVersion: 1,
            eventType: 'MatchResultRecorded',
            payload: {
                eventId: EVENT_ID,
                occurredOn: OCCURRED_ON,
                aggregateId: 40,
                tournamentId: 1,
                phaseId: 10,
                groupId: 100,
                player1Id: 7,
                player2Id: 8,
                player1Score: 30,
                player2Score: 21,
                winnerPlayerId: 7
            }
        }
    },
    {
        topic: 'match.deleted',
        eventClass: MatchDeleted,
        buildEvents: () => [
            new MatchDeleted(matchContext),
            new MatchDeleted({ ...matchContext, groupId: null })
        ],
        message: {
            schemaVersion: 1,
            eventType: 'MatchDeleted',
            payload: {
                eventId: EVENT_ID,
                occurredOn: OCCURRED_ON,
                aggregateId: 40,
                tournamentId: 1,
                phaseId: 10,
                groupId: null,
                player1Id: 7,
                player2Id: 8
            }
        }
    },
    {
        topic: 'phase.completed',
        eventClass: PhaseCompleted,
        buildEvents: () => [new PhaseCompleted(10, 1)],
        message: {
            schemaVersion: 1,
            eventType: 'PhaseCompleted',
            payload: { eventId: EVENT_ID, occurredOn: OCCURRED_ON, aggregateId: 10, tournamentId: 1 }
        }
    },
    {
        topic: 'user.registered',
        eventClass: UserRegistered,
        buildEvents: () => [new UserRegistered(25)],
        message: {
            schemaVersion: 1,
            eventType: 'UserRegistered',
            payload: { eventId: EVENT_ID, occurredOn: OCCURRED_ON, aggregateId: 25 }
        }
    },
    {
        topic: 'group.standings',
        eventClass: GroupStandingsUpdated,
        buildEvents: () => [
            new GroupStandingsUpdated(100, [
                { playerId: 7, wins: 1, points: 30, matchesPlayed: 1 },
                { playerId: 8, wins: 0, points: 21, matchesPlayed: 1 }
            ]),
            new GroupStandingsUpdated(100, [])
        ],
        message: {
            schemaVersion: 1,
            eventType: 'GroupStandingsUpdated',
            payload: {
                eventId: EVENT_ID,
                occurredOn: OCCURRED_ON,
                aggregateId: 100,
                standings: [{ playerId: 7, wins: 1, points: 30, matchesPlayed: 1 }]
            }
        }
    }
];
