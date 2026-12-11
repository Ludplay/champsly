import { buildMatch } from '../../../../support/build-entity';
import { MatchStatus, Score } from '../../../../../src/shared/value-objects';

describe('Match.recordResult()', () => {
    const PLAYER1_ID = 7;
    const PLAYER2_ID = 8;

    it('stores both scores', () => {
        const match = buildMatch({ player1_id: PLAYER1_ID, player2_id: PLAYER2_ID });
        const score = new Score(30, 21);

        match.recordResult(score);

        expect(match.player1_score).toBe(30);
        expect(match.player2_score).toBe(21);
    });

    it('sets player1 as winner when player1 scores more', () => {
        const match = buildMatch({ player1_id: PLAYER1_ID, player2_id: PLAYER2_ID });
        const score = new Score(30, 21);

        match.recordResult(score);

        expect(match.winner_player_id).toBe(PLAYER1_ID);
    });

    it('sets player2 as winner when player2 scores more', () => {
        const match = buildMatch({ player1_id: PLAYER1_ID, player2_id: PLAYER2_ID });
        const score = new Score(12, 30);

        match.recordResult(score);

        expect(match.winner_player_id).toBe(PLAYER2_ID);
    });

    it('leaves no winner on a draw', () => {
        const match = buildMatch({ player1_id: PLAYER1_ID, player2_id: PLAYER2_ID });
        const score = new Score(15, 15);

        match.recordResult(score);

        expect(match.winner_player_id).toBeNull();
    });

    it.each([MatchStatus.Waiting, MatchStatus.InProgress])('moves a %s match to finished', (initialStatus) => {
        const match = buildMatch({ status: initialStatus });
        const score = new Score(30, 21);

        match.recordResult(score);

        expect(match.status).toBe(MatchStatus.Finished);
    });

    it('replaces a previous result when recorded again', () => {
        const match = buildMatch({ player1_id: PLAYER1_ID, player2_id: PLAYER2_ID });
        const firstScore = new Score(30, 21);
        const correctedScore = new Score(18, 30);

        match.recordResult(firstScore);
        match.recordResult(correctedScore);

        expect(match.player1_score).toBe(18);
        expect(match.player2_score).toBe(30);
        expect(match.winner_player_id).toBe(PLAYER2_ID);
    });
});
