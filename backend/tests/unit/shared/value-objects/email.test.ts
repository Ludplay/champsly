import { Email } from '../../../../src/shared/value-objects';

describe('Email', () => {
    it('trims and lower-cases the address', () => {
        const email = new Email('  Ana.Silva@Example.COM ');

        expect(email.value).toBe('ana.silva@example.com');
        expect(email.toString()).toBe('ana.silva@example.com');
    });

    it.each([
        '',
        'ana',
        'ana@',
        '@example.com',
        'ana@example',
        'ana silva@example.com'
    ])('rejects "%s"', (invalidAddress) => {
        const createEmail = () => new Email(invalidAddress);

        expect(createEmail).toThrow('Email must be a valid email address');
    });

    describe('equals()', () => {
        it('is true for the same address written differently', () => {
            const email = new Email('ana@example.com');
            const sameEmail = new Email(' ANA@example.com');

            expect(email.equals(sameEmail)).toBe(true);
        });

        it('is false for different addresses', () => {
            const email = new Email('ana@example.com');
            const otherEmail = new Email('bia@example.com');

            expect(email.equals(otherEmail)).toBe(false);
        });
    });
});
