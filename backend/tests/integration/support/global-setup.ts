import { execFileSync } from 'child_process';
import path from 'path';
import dotenv from 'dotenv';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

const BACKEND_ROOT = path.resolve(__dirname, '../../..');
const TEST_ENV_FILE = path.join(BACKEND_ROOT, '.env.test');
const SEQUELIZE_CLI = path.join(BACKEND_ROOT, 'node_modules', '.bin', 'sequelize');

declare global {
    var integrationPostgres: StartedPostgreSqlContainer | undefined;
}

// Overrides anything already in process.env; backend/.env is loaded later without override, so it can't win.
function loadTestEnvironment(): void {
    const loadOptions = { path: TEST_ENV_FILE, override: true, quiet: true };
    const result = dotenv.config(loadOptions);

    if (result.error) {
        throw result.error;
    }
}

function getPostgresImage(): string {
    const image = process.env.TEST_POSTGRES_IMAGE;

    if (!image) {
        throw new Error(`TEST_POSTGRES_IMAGE must be set in ${TEST_ENV_FILE}`);
    }

    return image;
}

// The read pool is pointed at the container too, so DB_READ_* from backend/.env can't reach the dev database.
function exportDatabaseEnvironment(container: StartedPostgreSqlContainer): void {
    const host = container.getHost();
    const port = String(container.getPort());
    const username = container.getUsername();
    const password = container.getPassword();

    const databaseEnvironment = {
        DB_HOST: host,
        DB_PORT: port,
        DB_USERNAME: username,
        DB_PASSWORD: password,
        DB_DATABASE: container.getDatabase(),
        DB_READ_HOST: host,
        DB_READ_PORT: port,
        DB_READ_USERNAME: username,
        DB_READ_PASSWORD: password
    };

    Object.assign(process.env, databaseEnvironment);
}

function runMigrations(): void {
    const migrateArguments = ['--import', 'tsx', SEQUELIZE_CLI, 'db:migrate'];
    const execOptions = { cwd: BACKEND_ROOT, env: process.env, stdio: 'pipe' as const };

    execFileSync(process.execPath, migrateArguments, execOptions);
}

export default async function globalSetup(): Promise<void> {
    loadTestEnvironment();

    const postgresImage = getPostgresImage();
    const container = await new PostgreSqlContainer(postgresImage).start();
    globalThis.integrationPostgres = container;

    exportDatabaseEnvironment(container);
    runMigrations();
}
