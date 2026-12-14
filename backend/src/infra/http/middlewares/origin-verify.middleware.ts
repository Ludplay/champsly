import { timingSafeEqual } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const ORIGIN_VERIFY_HEADER = 'x-origin-verify';
const PROBE_PATHS = new Set(['/health', '/health/ready']);

function isSameSecret(expectedSecret: string, receivedSecret: string): boolean {
    const expected = Buffer.from(expectedSecret);
    const received = Buffer.from(receivedSecret);

    if (expected.length !== received.length) {
        return false;
    }

    return timingSafeEqual(expected, received);
}

// Rejects requests that bypassed the API gateway, which adds the secret header. Off while ORIGIN_VERIFY_SECRET is unset.
export function originVerify(req: Request, res: Response, next: NextFunction): void {
    const expectedSecret = process.env.ORIGIN_VERIFY_SECRET;

    if (!expectedSecret || PROBE_PATHS.has(req.path)) {
        next();
        return;
    }

    const receivedSecret = req.get(ORIGIN_VERIFY_HEADER) ?? '';

    if (!isSameSecret(expectedSecret, receivedSecret)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
    }

    next();
}
