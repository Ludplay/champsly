import type { Request, Response, NextFunction } from 'express';
import { originVerify } from '../../../../../src/infra/http/middlewares/origin-verify.middleware';

const SECRET = 'gateway-secret';

function buildRequest(path: string, headerValue?: string): Request {
    const request = {
        path,
        get: (name: string) => (name.toLowerCase() === 'x-origin-verify' ? headerValue : undefined)
    };

    return request as unknown as Request;
}

function buildResponse(): Response {
    const response = {
        status: jest.fn(),
        json: jest.fn()
    };
    response.status.mockReturnValue(response);

    return response as unknown as Response;
}

describe('originVerify', () => {
    const originalEnv = { ...process.env };
    let next: jest.MockedFunction<NextFunction>;

    beforeEach(() => {
        next = jest.fn();
    });

    afterEach(() => {
        process.env = { ...originalEnv };
    });

    it('lets every request through when ORIGIN_VERIFY_SECRET is unset', () => {
        delete process.env.ORIGIN_VERIFY_SECRET;
        const request = buildRequest('/api/v1/players');

        originVerify(request, buildResponse(), next);

        expect(next).toHaveBeenCalled();
    });

    it('lets a request with the right header through', () => {
        process.env.ORIGIN_VERIFY_SECRET = SECRET;
        const request = buildRequest('/api/v1/players', SECRET);

        originVerify(request, buildResponse(), next);

        expect(next).toHaveBeenCalled();
    });

    it.each([
        ['missing', undefined],
        ['wrong', 'not-the-secret'],
        ['a prefix of the secret', 'gateway']
    ])('returns 403 when the header is %s', (_case, headerValue) => {
        process.env.ORIGIN_VERIFY_SECRET = SECRET;
        const request = buildRequest('/api/v1/players', headerValue);
        const response = buildResponse();

        originVerify(request, response, next);

        expect(response.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it('returns 403 for /metrics without the header', () => {
        process.env.ORIGIN_VERIFY_SECRET = SECRET;
        const request = buildRequest('/metrics');
        const response = buildResponse();

        originVerify(request, response, next);

        expect(response.status).toHaveBeenCalledWith(403);
    });

    it.each(['/health', '/health/ready'])('lets the %s probe through without the header', (path) => {
        process.env.ORIGIN_VERIFY_SECRET = SECRET;
        const request = buildRequest(path);

        originVerify(request, buildResponse(), next);

        expect(next).toHaveBeenCalled();
    });
});
