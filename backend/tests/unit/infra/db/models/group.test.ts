import { buildGroup } from '../../../../support/build-entity';

describe('Group.canAddPlayer()', () => {
    it('is true for a player not yet in the group', () => {
        const group = buildGroup();
        const currentPlayerIds = [1, 2, 3];

        expect(group.canAddPlayer(4, currentPlayerIds)).toBe(true);
    });

    it('is true for an empty group', () => {
        const group = buildGroup();

        expect(group.canAddPlayer(4, [])).toBe(true);
    });

    it('is false for a player already in the group', () => {
        const group = buildGroup();
        const currentPlayerIds = [1, 2, 3];

        expect(group.canAddPlayer(2, currentPlayerIds)).toBe(false);
    });
});
