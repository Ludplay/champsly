import { randomUUID } from 'crypto';
import supertest, { type Response } from 'supertest';
import container from '../../../src/infra/config/register';
import { createApp } from '../../../src/infra/http/create-app';
import { TournamentStatus } from '../../../src/shared/value-objects';

export const api = supertest(createApp(container));

export const VALID_PASSWORD = 'Str0ngPassword';

// Outbox rows store the whole event envelope; the event's own fields sit under payload.
export interface OutboxEnvelope {
    schemaVersion: number;
    eventType: string;
    payload: { aggregateId: number; [field: string]: unknown };
}

export interface RegisteredUser {
    id: number;
    email: string;
    accessToken: string;
    refreshCookie: string;
}

// Every test works on its own users and data, so test files can share one database and run in parallel.
export function uniqueEmail(): string {
    return `user-${randomUUID()}@example.com`;
}

export function bearer(accessToken: string): string {
    return `Bearer ${accessToken}`;
}

export function getRefreshCookie(response: Response): string {
    const setCookieHeader = response.headers['set-cookie'] as unknown as string[] | undefined;
    const refreshCookie = setCookieHeader?.find((cookie) => cookie.startsWith('refresh_token='));

    if (!refreshCookie) {
        throw new Error('Response did not set a refresh_token cookie');
    }

    const [nameAndValue] = refreshCookie.split(';');

    return nameAndValue;
}

export async function registerUser(email: string = uniqueEmail()): Promise<RegisteredUser> {
    const registrationBody = { name: 'Ana Silva', email, password: VALID_PASSWORD };
    const response = await api.post('/api/v1/auth/register').send(registrationBody).expect(201);

    return {
        id: response.body.user.id,
        email,
        accessToken: response.body.accessToken,
        refreshCookie: getRefreshCookie(response)
    };
}

export async function createPlayers(user: RegisteredUser, count: number): Promise<number[]> {
    const playerIds: number[] = [];

    for (let index = 1; index <= count; index++) {
        const playerBody = { name: `Player ${index}` };
        const response = await api.post('/api/v1/player').set('Authorization', bearer(user.accessToken)).send(playerBody).expect(200);

        playerIds.push(response.body.id);
    }

    return playerIds;
}

export interface TournamentInput {
    name: string;
    groups_quantity: number;
    phases_quantity: number;
    status: string;
    players: { player_id: number }[];
}

export function buildTournamentInput(playerIds: number[], overrides: Partial<TournamentInput> = {}): TournamentInput {
    return {
        name: 'Spring Cup',
        groups_quantity: 1,
        phases_quantity: 2,
        status: TournamentStatus.Draft,
        players: playerIds.map((playerId) => ({ player_id: playerId })),
        ...overrides
    };
}

export async function createTournament(user: RegisteredUser, input: TournamentInput): Promise<{ id: number }> {
    const response = await api.post('/api/v1/tournament').set('Authorization', bearer(user.accessToken)).send(input).expect(200);

    return response.body;
}
