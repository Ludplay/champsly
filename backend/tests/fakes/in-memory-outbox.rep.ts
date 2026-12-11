import type { Transaction } from 'sequelize';
import type { OutboxRepository } from '../../src/shared/repositories/outbox.types';
import type { RequiredTransactionOptions } from '../../src/shared/persistence/transaction-manager.types';
import type { DomainEvent } from '../../src/shared/events/domain-event';
import type { FakeTransactionManager } from './fake-transaction-manager';

interface OutboxEntry {
    event: DomainEvent;
    transaction: Transaction;
}

export class InMemoryOutboxRepository implements OutboxRepository {
    private entries: OutboxEntry[] = [];
    private transactionManager: FakeTransactionManager;

    constructor(transactionManager: FakeTransactionManager) {
        this.transactionManager = transactionManager;
    }

    async add(event: DomainEvent, options: RequiredTransactionOptions): Promise<void> {
        const entry: OutboxEntry = { event, transaction: options.transaction };

        this.entries.push(entry);
    }

    // Like the real outbox: an event only exists if the transaction that wrote it committed.
    committedEvents(): DomainEvent[] {
        const committedEntries = this.entries.filter((entry) => this.transactionManager.isCommitted(entry.transaction));

        return committedEntries.map((entry) => entry.event);
    }
}
