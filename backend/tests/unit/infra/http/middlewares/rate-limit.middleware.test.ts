import type { Request } from 'express';
import { resolveClientIp } from '../../../../../src/infra/http/middlewares/rate-limit.middleware';

const SOCKET_IP = '3.235.34.86';
const GATEWAY_CLIENT_IP = '201.182.169.52';

function buildRequest(clientIpHeader?: string): Request {
    const request = {
        ip: SOCKET_IP,
        get: (name: string) => (name.toLowerCase() === 'x-client-ip' ? clientIpHeader : undefined)
    };

    return request as unknown as Request;
}

describe('resolveClientIp', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
        process.env = { ...originalEnv };
    });

    it('uses the gateway client-IP header when ORIGIN_VERIFY_SECRET is set', () => {
        process.env.ORIGIN_VERIFY_SECRET = 'gateway-secret';
        const request = buildRequest(GATEWAY_CLIENT_IP);

        expect(resolveClientIp(request)).toBe(GATEWAY_CLIENT_IP);
    });

    it('ignores the client-IP header when ORIGIN_VERIFY_SECRET is unset', () => {
        delete process.env.ORIGIN_VERIFY_SECRET;
        const request = buildRequest('7.7.7.7');

        expect(resolveClientIp(request)).toBe(SOCKET_IP);
    });

    it('falls back to the socket IP when the gateway header is missing', () => {
        process.env.ORIGIN_VERIFY_SECRET = 'gateway-secret';
        const request = buildRequest();

        expect(resolveClientIp(request)).toBe(SOCKET_IP);
    });
});
