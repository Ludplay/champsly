import type { Transaction } from 'sequelize';
import type { TransactionManager } from '../../src/shared/persistence/transaction-manager.types';

// Records how each transaction ended. Repository fakes apply writes immediately; only the outbox fake honours rollback.
export class FakeTransactionManager implements TransactionManager {
    readonly committed: Transaction[] = [];
    readonly rolledBack: Transaction[] = [];
    private transactionCount = 0;

    async run<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
        this.transactionCount += 1;
        const transaction = { fakeTransactionId: this.transactionCount } as unknown as Transaction;

        try {
            const result = await work(transaction);
            this.committed.push(transaction);

            return result;
        } catch (error) {
            this.rolledBack.push(transaction);
            throw error;
        }
    }

    isCommitted(transaction: Transaction): boolean {
        return this.committed.includes(transaction);
    }
}
