import fs from 'fs';
import path from 'path';
import {
    getAllRegistrations,
    serializeEvent,
    deserializeEvent,
    UnsupportedEventSchemaError
} from '../../src/infra/adapters/events/event-registry';
import { checkAgainstSchema, getSchemaTopics, SCHEMAS_DIRECTORY } from './support/event-schemas';
import { EVENT_SAMPLES, type EventSample } from './support/event-samples';

function sortedTopics(topics: string[]): string[] {
    return [...topics].sort();
}

function parseSerialized(sample: EventSample) {
    return sample.buildEvents().map((event) => JSON.parse(serializeEvent(event).value));
}

describe('Kafka event contracts', () => {
    describe('every registered event', () => {
        const registeredTopics = getAllRegistrations().map((registration) => registration.topic);

        it('has exactly one schema file, and every schema file has a registered event', () => {
            expect(sortedTopics(getSchemaTopics())).toEqual(sortedTopics(registeredTopics));
        });

        it('has a contract sample', () => {
            const sampledTopics = EVENT_SAMPLES.map((sample) => sample.topic);

            expect(sortedTopics(sampledTopics)).toEqual(sortedTopics(registeredTopics));
        });

        it.each(getAllRegistrations())('pins the same schemaVersion in its schema as in the registry ($topic)', (registration) => {
            const schemaPath = path.join(SCHEMAS_DIRECTORY, `${registration.topic}.schema.json`);
            const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

            expect(schema.properties.schemaVersion.const).toBe(registration.schemaVersion);
            expect(schema.properties.eventType.const).toBe(registration.eventClass.name);
        });
    });

    describe.each(EVENT_SAMPLES)('$topic', (sample) => {
        describe('producer', () => {
            it('serializes every event to a message that matches the schema', () => {
                const envelopes = parseSerialized(sample);

                envelopes.forEach((envelope) => {
                    const schemaCheck = checkAgainstSchema(sample.topic, envelope);

                    expect(schemaCheck.errors).toEqual([]);
                });
            });

            it('fails the schema when a payload field is renamed', () => {
                const [envelope] = parseSerialized(sample);
                const { aggregateId, ...otherFields } = envelope.payload;
                const renamedEnvelope = { ...envelope, payload: { ...otherFields, aggregate_id: aggregateId } };

                const schemaCheck = checkAgainstSchema(sample.topic, renamedEnvelope);

                expect(schemaCheck.valid).toBe(false);
            });

            it('fails the schema when the schemaVersion changes', () => {
                const [envelope] = parseSerialized(sample);
                const nextVersionEnvelope = { ...envelope, schemaVersion: envelope.schemaVersion + 1 };

                const schemaCheck = checkAgainstSchema(sample.topic, nextVersionEnvelope);

                expect(schemaCheck.valid).toBe(false);
            });
        });

        describe('consumer', () => {
            it('uses a sample message that matches the schema', () => {
                const schemaCheck = checkAgainstSchema(sample.topic, sample.message);

                expect(schemaCheck.errors).toEqual([]);
            });

            it('deserializes the message into the right event with the same fields', () => {
                const messageValue = JSON.stringify(sample.message);
                const { occurredOn, ...otherFields } = sample.message.payload;

                const event = deserializeEvent(sample.topic, messageValue);

                expect(event).toBeInstanceOf(sample.eventClass);
                expect(event).toMatchObject(otherFields);
                expect(event.occurredOn).toEqual(new Date(occurredOn as string));
            });

            it('gets back an equal event from what the producer sent', () => {
                const events = sample.buildEvents();

                events.forEach((event) => {
                    const serializedMessage = serializeEvent(event);

                    const consumedEvent = deserializeEvent(serializedMessage.topic, serializedMessage.value);

                    expect(consumedEvent).toEqual(event);
                });
            });

            it('rejects a message with an unsupported schemaVersion', () => {
                const nextVersionMessage = { ...sample.message, schemaVersion: sample.message.schemaVersion + 1 };
                const messageValue = JSON.stringify(nextVersionMessage);

                const consume = () => deserializeEvent(sample.topic, messageValue);

                expect(consume).toThrow(UnsupportedEventSchemaError);
            });
        });
    });

    it('keeps personal data out of UserRegistered', () => {
        const userRegisteredSample = EVENT_SAMPLES.find((sample) => sample.topic === 'user.registered')!;
        const messageWithEmail = {
            ...userRegisteredSample.message,
            payload: { ...userRegisteredSample.message.payload, email: 'ana@example.com' }
        };

        const schemaCheck = checkAgainstSchema('user.registered', messageWithEmail);

        expect(schemaCheck.valid).toBe(false);
    });

    it('rejects a message on an unregistered topic', () => {
        const consume = () => deserializeEvent('tournament.renamed', '{}');

        expect(consume).toThrow('No event registered for topic tournament.renamed');
    });
});
