import { Dialect } from 'sequelize';
import { EnvConfig } from './config-sequelize.types';
import { buildDbSslOptions } from './db-ssl-options';

require('dotenv').config({ quiet: true });

const baseConfig: EnvConfig = {
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    host: process.env.DB_HOST,
    dialect: process.env.DB_DIALECT as Dialect,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    dialectOptions: buildDbSslOptions(),
};

const testConfig: EnvConfig = {
    ...baseConfig,
    logging: false,
};

// No SQL logging: the outbox relay polls continuously and would flood the shipped logs.
const productionConfig: EnvConfig = {
    ...baseConfig,
    logging: false,
};

const config: Record<string, EnvConfig> = {
    development: baseConfig,
    test: testConfig,
    production: productionConfig,
};

export = config;
