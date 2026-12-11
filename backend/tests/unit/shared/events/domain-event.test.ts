import { TournamentCreated } from '../../../../src/shared/events';
import type { DomainEventMetadata } from '../../../../src/shared/events/domain-event';

const UUID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('DomainEvent', () => {
    it('gets a fresh identity when created', () => {
        const before = Date.now();

        const event = new TournamentCreated(5, 'Spring Cup');

        expect(event.eventId).toMatch(UUID_FORMAT);
        expect(event.occurredOn.getTime()).toBeGreaterThanOrEqual(before);
        expect(event.occurredOn.getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('gives every new event a different eventId', () => {
        const firstEvent = new TournamentCreated(5, 'Spring Cup');
        const secondEvent = new TournamentCreated(5, 'Spring Cup');

        expect(firstEvent.eventId).not.toBe(secondEvent.eventId);
    });

    it('keeps its original identity when rehydrated', () => {
        const metadata: DomainEventMetadata = {
            eventId: '3f1c2a4e-0b5d-4c6e-8f7a-9b0c1d2e3f40',
            occurredOn: new Date('2026-10-05T12:00:00.000Z')
        };

        const event = new TournamentCreated(5, 'Spring Cup', metadata);

        expect(event.eventId).toBe(metadata.eventId);
        expect(event.occurredOn).toEqual(metadata.occurredOn);
    });

    it('carries the aggregate id and its own fields', () => {
        const event = new TournamentCreated(5, 'Spring Cup');

        expect(event.aggregateId).toBe(5);
        expect(event.name).toBe('Spring Cup');
    });
});
