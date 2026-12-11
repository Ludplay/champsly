import type { ProcessedEventRepository } from '../../src/shared/repositories/processed-event.types';

export class InMemoryProcessedEventRepository implements ProcessedEventRepository {
    private processedKeys = new Set<string>();

    async markProcessed(consumerGroup: string, eventId: string): Promise<boolean> {
        const key = `${consumerGroup}:${eventId}`;

        if (this.processedKeys.has(key)) {
            return false;
        }

        this.processedKeys.add(key);

        return true;
    }
}
