import { db } from '../../src/infra/db/models';
import TokenService from '../../src/infra/auth/token-service';
import { AccountStatus } from '../../src/shared/value-objects';
import { api, bearer, getRefreshCookie, registerUser, uniqueEmail, VALID_PASSWORD, type OutboxEnvelope } from './support/api';

// The verification email is sent by a Kafka consumer, which doesn't run in tests; this stores a token the same way it would.
async function issueVerificationToken(userId: number): Promise<string> {
    const tokenService = new TokenService();
    const issuedToken = tokenService.issueEmailVerificationToken();
    const tokenRecord = { user_id: userId, token_hash: issuedToken.tokenHash, expires_at: issuedToken.expiresAt };

    await db.EmailVerificationToken.create(tokenRecord);

    return issuedToken.token;
}

describe('auth', () => {
    describe('POST /api/v1/auth/register', () => {
        it('creates a pending user, returns an access token and sets an httpOnly refresh cookie', async () => {
            const email = uniqueEmail();
            const registrationBody = { name: 'Ana Silva', email, password: VALID_PASSWORD };

            const response = await api.post('/api/v1/auth/register').send(registrationBody).expect(201);

            const setCookieHeader = (response.headers['set-cookie'] as unknown as string[]).join(';');
            expect(response.body.user).toMatchObject({ email, status: AccountStatus.PendingVerification });
            expect(response.body.accessToken).toEqual(expect.any(String));
            expect(setCookieHeader).toContain('HttpOnly');
            expect(setCookieHeader).toContain('Path=/api/v1/auth');
        });

        it('stores the user with a password hash and a UserRegistered outbox row in the same transaction', async () => {
            const user = await registerUser();

            const storedUser = await db.User.findByPk(user.id);
            const outboxRows = await db.OutboxMessage.findAll({ where: { event_type: 'UserRegistered' } });
            const userOutboxRows = outboxRows.filter((row) => (row.payload as OutboxEnvelope).payload.aggregateId === user.id);

            expect(storedUser!.password_hash).not.toBe(VALID_PASSWORD);
            expect(userOutboxRows).toHaveLength(1);
            expect(userOutboxRows[0].published_at).toBeNull();
        });

        it('rejects a second account with the same email', async () => {
            const user = await registerUser();
            const duplicateBody = { name: 'Other', email: user.email.toUpperCase(), password: VALID_PASSWORD };

            await api.post('/api/v1/auth/register').send(duplicateBody).expect(409);
        });

        it('rejects a weak password', async () => {
            const weakPasswordBody = { name: 'Ana Silva', email: uniqueEmail(), password: 'weak' };

            const response = await api.post('/api/v1/auth/register').send(weakPasswordBody).expect(400);

            expect(JSON.stringify(response.body)).toContain('password');
        });
    });

    describe('POST /api/v1/auth/verify-email', () => {
        it('verifies the account once', async () => {
            const user = await registerUser();
            const verificationToken = await issueVerificationToken(user.id);

            const response = await api.post('/api/v1/auth/verify-email').send({ token: verificationToken }).expect(200);

            expect(response.body.user.status).toBe(AccountStatus.Verified);
            await api.post('/api/v1/auth/verify-email').send({ token: verificationToken }).expect(400);
        });

        it('rejects an unknown token', async () => {
            await api.post('/api/v1/auth/verify-email').send({ token: 'not-a-real-token' }).expect(400);
        });
    });

    describe('POST /api/v1/auth/login', () => {
        it('logs in with the right password', async () => {
            const user = await registerUser();
            const loginBody = { email: user.email, password: VALID_PASSWORD };

            const response = await api.post('/api/v1/auth/login').send(loginBody).expect(200);

            expect(response.body.user.id).toBe(user.id);
            expect(getRefreshCookie(response)).toMatch(/^refresh_token=/);
        });

        it('gives the same 401 for a wrong password and an unknown email', async () => {
            const user = await registerUser();
            const wrongPasswordBody = { email: user.email, password: 'Wr0ngPassword' };
            const unknownEmailBody = { email: uniqueEmail(), password: VALID_PASSWORD };

            const wrongPasswordResponse = await api.post('/api/v1/auth/login').send(wrongPasswordBody).expect(401);
            const unknownEmailResponse = await api.post('/api/v1/auth/login').send(unknownEmailBody).expect(401);

            expect(wrongPasswordResponse.body).toEqual(unknownEmailResponse.body);
        });
    });

    describe('POST /api/v1/auth/refresh', () => {
        it('rotates the refresh token and returns a new access token', async () => {
            const user = await registerUser();

            const response = await api.post('/api/v1/auth/refresh').set('Cookie', user.refreshCookie).expect(200);

            expect(response.body.accessToken).toEqual(expect.any(String));
            expect(getRefreshCookie(response)).not.toBe(user.refreshCookie);
        });

        it('revokes the whole chain when an already-rotated token is reused', async () => {
            const user = await registerUser();
            const rotationResponse = await api.post('/api/v1/auth/refresh').set('Cookie', user.refreshCookie).expect(200);
            const rotatedCookie = getRefreshCookie(rotationResponse);

            await api.post('/api/v1/auth/refresh').set('Cookie', user.refreshCookie).expect(401);

            await api.post('/api/v1/auth/refresh').set('Cookie', rotatedCookie).expect(401);
        });

        it('rejects a request without a cookie', async () => {
            await api.post('/api/v1/auth/refresh').expect(401);
        });
    });

    describe('POST /api/v1/auth/logout', () => {
        it('revokes the refresh token', async () => {
            const user = await registerUser();

            await api.post('/api/v1/auth/logout').set('Authorization', bearer(user.accessToken)).set('Cookie', user.refreshCookie).expect(204);

            await api.post('/api/v1/auth/refresh').set('Cookie', user.refreshCookie).expect(401);
        });
    });

    describe('protected routes', () => {
        it('reject a request without an access token', async () => {
            await api.get('/api/v1/get-tournaments').expect(401);
        });

        it('reject a tampered access token', async () => {
            const user = await registerUser();
            const tamperedToken = `${user.accessToken}x`;

            await api.get('/api/v1/get-tournaments').set('Authorization', bearer(tamperedToken)).expect(401);
        });
    });
});
