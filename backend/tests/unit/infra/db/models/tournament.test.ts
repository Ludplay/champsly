import { buildTournament } from '../../../../support/build-entity';
import { TournamentStatus } from '../../../../../src/shared/value-objects';

describe('Tournament', () => {
    describe('canStart()', () => {
        it('is true for a draft tournament', () => {
            const tournament = buildTournament({ status: TournamentStatus.Draft });

            expect(tournament.canStart()).toBe(true);
        });

        it.each([TournamentStatus.Active, TournamentStatus.Finished])('is false for a %s tournament', (status) => {
            const tournament = buildTournament({ status });

            expect(tournament.canStart()).toBe(false);
        });
    });

    describe('canFinish()', () => {
        it('is true for an active tournament', () => {
            const tournament = buildTournament({ status: TournamentStatus.Active });

            expect(tournament.canFinish()).toBe(true);
        });

        it.each([TournamentStatus.Draft, TournamentStatus.Finished])('is false for a %s tournament', (status) => {
            const tournament = buildTournament({ status });

            expect(tournament.canFinish()).toBe(false);
        });
    });
});
