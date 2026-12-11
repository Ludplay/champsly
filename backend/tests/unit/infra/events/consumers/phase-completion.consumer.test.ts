import PhaseCompletionConsumer from '../../../../../src/infra/events/consumers/phase-completion.consumer';
import { MatchResultRecorded, PhaseCompleted, type MatchResultRecordedProps } from '../../../../../src/shared/events';
import { MatchStatus, PhaseStatus } from '../../../../../src/shared/value-objects';
import { InMemoryProcessedEventRepository } from '../../../../fakes/in-memory-processed-event.rep';
import { createInMemoryWorld, seedTournamentWithMatch, type InMemoryWorld, type SeededMatch } from '../../../../support/in-memory-world';
import type { Match } from '../../../../support/offline-models';

function buildConsumer(world: InMemoryWorld, processedEventRepository: InMemoryProcessedEventRepository): PhaseCompletionConsumer {
    const dependencies = { ...world, processedEventRepository };

    return new PhaseCompletionConsumer(dependencies);
}

function finish(match: Match): void {
    match.status = MatchStatus.Finished;
}

function buildResultRecorded(seeded: SeededMatch): MatchResultRecorded {
    const eventProps: MatchResultRecordedProps = {
        matchId: seeded.match.id,
        tournamentId: seeded.tournament.id,
        phaseId: seeded.phase.id,
        groupId: seeded.match.group_id,
        player1Id: seeded.match.player1_id,
        player2Id: seeded.match.player2_id,
        player1Score: 30,
        player2Score: 21,
        winnerPlayerId: seeded.match.player1_id
    };

    return new MatchResultRecorded(eventProps);
}

describe('PhaseCompletionConsumer', () => {
    let world: InMemoryWorld;
    let seeded: SeededMatch;
    let processedEventRepository: InMemoryProcessedEventRepository;

    beforeEach(() => {
        world = createInMemoryWorld();
        seeded = seedTournamentWithMatch(world);
        processedEventRepository = new InMemoryProcessedEventRepository();
    });

    it('finishes the phase and writes PhaseCompleted after its last result', async () => {
        finish(seeded.match);
        const consumer = buildConsumer(world, processedEventRepository);
        const event = buildResultRecorded(seeded);

        await consumer.handle(event);

        const committedEvents = world.outboxRepository.committedEvents();
        expect(seeded.phase.status).toBe(PhaseStatus.Finished);
        expect(committedEvents).toHaveLength(1);
        expect(committedEvents[0]).toBeInstanceOf(PhaseCompleted);
        expect(committedEvents[0]).toMatchObject({ aggregateId: seeded.phase.id, tournamentId: seeded.tournament.id });
    });

    it('does nothing while the phase still has unfinished matches', async () => {
        finish(seeded.match);
        const pendingMatchRecord = { ...seeded.match.get({ plain: true }), id: undefined, status: MatchStatus.Waiting };
        await world.matchRepository.create(pendingMatchRecord);
        const consumer = buildConsumer(world, processedEventRepository);
        const event = buildResultRecorded(seeded);

        await consumer.handle(event);

        expect(seeded.phase.status).toBe(PhaseStatus.InProgress);
        expect(world.outboxRepository.committedEvents()).toHaveLength(0);
        expect(world.transactionManager.committed).toHaveLength(0);
    });

    it('ignores a redelivery of the same event', async () => {
        finish(seeded.match);
        const consumer = buildConsumer(world, processedEventRepository);
        const event = buildResultRecorded(seeded);

        await consumer.handle(event);
        seeded.phase.status = PhaseStatus.InProgress;
        await consumer.handle(event);

        expect(seeded.phase.status).toBe(PhaseStatus.InProgress);
        expect(world.outboxRepository.committedEvents()).toHaveLength(1);
    });

    it('completes the phase only once when two different results arrive', async () => {
        finish(seeded.match);
        const consumer = buildConsumer(world, processedEventRepository);
        const firstEvent = buildResultRecorded(seeded);
        const secondEvent = buildResultRecorded(seeded);

        await consumer.handle(firstEvent);
        await consumer.handle(secondEvent);

        expect(world.outboxRepository.committedEvents()).toHaveLength(1);
    });
});
