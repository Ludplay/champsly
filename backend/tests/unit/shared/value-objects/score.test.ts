import { Score } from '../../../../src/shared/value-objects';

describe('Score', () => {
    it('keeps both players\' points', () => {
        const score = new Score(12, 9);

        expect(score.player1).toBe(12);
        expect(score.player2).toBe(9);
    });

    it('accepts zero', () => {
        const score = new Score(0, 0);

        expect(score.player1).toBe(0);
        expect(score.player2).toBe(0);
    });

    it.each([
        [-1, 0],
        [0, -1]
    ])('rejects negative points (%i, %i)', (player1, player2) => {
        const createScore = () => new Score(player1, player2);

        expect(createScore).toThrow('must be a non-negative integer');
    });

    it.each([
        [1.5, 0],
        [0, 2.5],
        [Number.NaN, 0],
        [0, Number.POSITIVE_INFINITY]
    ])('rejects non-integer points (%p, %p)', (player1, player2) => {
        const createScore = () => new Score(player1, player2);

        expect(createScore).toThrow('must be a non-negative integer');
    });

    describe('winner()', () => {
        it('is player1 when player1 has more points', () => {
            const score = new Score(30, 12);

            expect(score.winner()).toBe('player1');
        });

        it('is player2 when player2 has more points', () => {
            const score = new Score(12, 30);

            expect(score.winner()).toBe('player2');
        });

        it('is null on a draw', () => {
            const score = new Score(15, 15);

            expect(score.winner()).toBeNull();
        });
    });
});
