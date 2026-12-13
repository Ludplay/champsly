import fs from 'fs';
import { EnvConfig } from './config-sequelize.types';

// TLS only when DB_SSL=true (RDS); dev and tests talk to a plain local Postgres.
export function buildDbSslOptions(): EnvConfig['dialectOptions'] {
    if (process.env.DB_SSL !== 'true') {
        return undefined;
    }

    const caPath = process.env.DB_SSL_CA_PATH;

    if (!caPath) {
        throw new Error('DB_SSL_CA_PATH is required when DB_SSL=true');
    }

    const sslOptions = {
        rejectUnauthorized: true,
        ca: fs.readFileSync(caPath, 'utf8'),
    };

    return { ssl: sslOptions };
}
