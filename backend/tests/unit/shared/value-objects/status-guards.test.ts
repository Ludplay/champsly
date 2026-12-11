import {
    TournamentStatus, isTournamentStatus,
    MatchStatus, isMatchStatus,
    PhaseStatus, isPhaseStatus,
    PhaseType, isPhaseType,
    AccountStatus, isAccountStatus
} from '../../../../src/shared/value-objects';

interface StatusGuardCase {
    name: string;
    guard: (value: string) => boolean;
    validValues: string[];
}

const guards: StatusGuardCase[] = [
    { name: 'isTournamentStatus', guard: isTournamentStatus, validValues: Object.values(TournamentStatus) },
    { name: 'isMatchStatus', guard: isMatchStatus, validValues: Object.values(MatchStatus) },
    { name: 'isPhaseStatus', guard: isPhaseStatus, validValues: Object.values(PhaseStatus) },
    { name: 'isPhaseType', guard: isPhaseType, validValues: Object.values(PhaseType) },
    { name: 'isAccountStatus', guard: isAccountStatus, validValues: Object.values(AccountStatus) }
];

describe.each(guards)('$name', ({ guard, validValues }) => {
    it.each(validValues)('accepts "%s"', (value) => {
        expect(guard(value)).toBe(true);
    });

    it.each(['', 'unknown', 'FINISHED', 'Draft', ' waiting'])('rejects "%s"', (value) => {
        expect(guard(value)).toBe(false);
    });
});
