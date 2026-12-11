import { db, readDb } from '../../../src/infra/db/models';

// Each test file opens its own pools; closing them lets the worker exit.
afterAll(async () => {
    await db.sequelize.close();
    await readDb.sequelize.close();
});
