import RegistrationInteractor from '../../../../src/interactors/auth/registration.bs';
import PasswordHasher from '../../../../src/infra/auth/password-hasher';
import TokenService from '../../../../src/infra/auth/token-service';
import { UserRegistered } from '../../../../src/shared/events';
import { ConflictError } from '../../../../src/shared/errors';
import { AccountStatus } from '../../../../src/shared/value-objects';
import { FakeTransactionManager } from '../../../fakes/fake-transaction-manager';
import { InMemoryOutboxRepository } from '../../../fakes/in-memory-outbox.rep';
import { InMemoryUserRepository } from '../../../fakes/in-memory-user.rep';
import { InMemoryRefreshTokenRepository } from '../../../fakes/in-memory-refresh-token.rep';

const REGISTRATION_INPUT = { name: 'Ana Silva', email: ' Ana@Example.com ', password: 'correct-horse-battery' };

function buildRegistration() {
    const transactionManager = new FakeTransactionManager();
    const outboxRepository = new InMemoryOutboxRepository(transactionManager);
    const userRepository = new InMemoryUserRepository();
    const refreshTokenRepository = new InMemoryRefreshTokenRepository();
    const passwordHasher = new PasswordHasher();
    const tokenService = new TokenService();

    const interactor = new RegistrationInteractor({
        userRepository,
        refreshTokenRepository,
        passwordHasher,
        tokenService,
        outboxRepository,
        transactionManager
    });

    return { interactor, transactionManager, outboxRepository, userRepository, refreshTokenRepository, passwordHasher, tokenService };
}

describe('RegistrationInteractor', () => {
    const originalEnvironment = process.env;

    beforeAll(() => {
        // The lowest bcrypt cost keeps hashing fast; the secret only has to exist.
        process.env = { ...originalEnvironment, JWT_ACCESS_SECRET: 'unit-test-secret', PASSWORD_HASH_COST: '4' };
    });

    afterAll(() => {
        process.env = originalEnvironment;
    });

    it('creates a pending user with a normalized email', async () => {
        const { interactor } = buildRegistration();

        const output = await interactor.execute(REGISTRATION_INPUT);

        expect(output.user).toMatchObject({ name: 'Ana Silva', email: 'ana@example.com', status: AccountStatus.PendingVerification });
    });

    it('stores a password hash, never the password', async () => {
        const { interactor, userRepository, passwordHasher } = buildRegistration();

        const output = await interactor.execute(REGISTRATION_INPUT);

        const storedUser = await userRepository.findById(output.user.id);
        const passwordMatches = await passwordHasher.compare(REGISTRATION_INPUT.password, storedUser!.password_hash);
        expect(storedUser!.password_hash).not.toBe(REGISTRATION_INPUT.password);
        expect(passwordMatches).toBe(true);
    });

    it('stores only the hash of the refresh token it returns', async () => {
        const { interactor, refreshTokenRepository, tokenService } = buildRegistration();

        const output = await interactor.execute(REGISTRATION_INPUT);

        const expectedHash = tokenService.hashOpaqueToken(output.refreshToken);
        const storedToken = await refreshTokenRepository.findByTokenHash(expectedHash);
        expect(storedToken).toMatchObject({ user_id: output.user.id });
        expect(storedToken!.token_hash).not.toBe(output.refreshToken);
    });

    it('returns an access token for the new user', async () => {
        const { interactor, tokenService } = buildRegistration();

        const output = await interactor.execute(REGISTRATION_INPUT);

        const claims = tokenService.verifyAccessToken(output.accessToken);
        expect(claims.sub).toBe(String(output.user.id));
    });

    it('writes UserRegistered with only the user id to the outbox', async () => {
        const { interactor, outboxRepository } = buildRegistration();

        const output = await interactor.execute(REGISTRATION_INPUT);

        const committedEvents = outboxRepository.committedEvents();
        expect(committedEvents).toHaveLength(1);
        expect(committedEvents[0]).toBeInstanceOf(UserRegistered);
        expect(committedEvents[0].aggregateId).toBe(output.user.id);
        expect(Object.keys(committedEvents[0]).sort()).toEqual(['aggregateId', 'eventId', 'occurredOn']);
    });

    it('rejects a second account with the same email and writes no event for it', async () => {
        const { interactor, outboxRepository, transactionManager } = buildRegistration();
        await interactor.execute(REGISTRATION_INPUT);
        const sameEmailInput = { ...REGISTRATION_INPUT, email: 'ANA@example.com' };

        await expect(interactor.execute(sameEmailInput)).rejects.toThrow(ConflictError);

        expect(transactionManager.rolledBack).toHaveLength(1);
        expect(outboxRepository.committedEvents()).toHaveLength(1);
    });

    it('rejects an invalid email before touching storage', async () => {
        const { interactor, userRepository } = buildRegistration();
        const invalidInput = { ...REGISTRATION_INPUT, email: 'not-an-email' };

        await expect(interactor.execute(invalidInput)).rejects.toThrow('Email must be a valid email address');

        expect(userRepository.table.all()).toHaveLength(0);
    });
});
