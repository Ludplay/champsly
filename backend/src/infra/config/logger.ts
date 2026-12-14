import pino from 'pino';

const REDACTED_PATHS = [
    'req.headers.authorization',
    'req.headers.cookie',
    'req.headers["x-origin-verify"]',
    'res.headers["set-cookie"]'
];

const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    redact: REDACTED_PATHS
});

export = logger;

