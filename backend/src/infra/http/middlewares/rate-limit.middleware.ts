import { Request, Response } from 'express';
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const WRITE_METHODS = ['POST', 'PUT', 'DELETE'];
const GATEWAY_CLIENT_IP_HEADER = 'x-client-ip';

// Integration tests send far more requests per minute than a real client from one IP.
const isTestEnvironment = process.env.NODE_ENV === 'test';

const handler = (req: Request, res: Response) => {
    res.status(429).json({ error: 'Too many requests, please try again later.' });
};

// Behind the API gateway the socket peer is the gateway, so its client-IP header is used instead.
// Only trusted while ORIGIN_VERIFY_SECRET is set: requests without the gateway's secret never get this far.
export function resolveClientIp(req: Request): string {
    const isBehindGateway = Boolean(process.env.ORIGIN_VERIFY_SECRET);
    const gatewayClientIp = req.get(GATEWAY_CLIENT_IP_HEADER);

    if (isBehindGateway && gatewayClientIp) {
        return gatewayClientIp;
    }

    return req.ip ?? '';
}

export function clientRateLimitKey(req: Request): string {
    const clientIp = resolveClientIp(req);

    return ipKeyGenerator(clientIp);
}

export const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientRateLimitKey,
    handler,
    skip: () => isTestEnvironment
});

export const writeLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientRateLimitKey,
    handler,
    skip: (req: Request) => isTestEnvironment || !WRITE_METHODS.includes(req.method)
});

// Tighter than the global limiter — blunts credential stuffing (login) and
// verification-token brute-forcing (verify-email), scoped to /auth/* only.
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientRateLimitKey,
    handler,
    skip: () => isTestEnvironment
});
