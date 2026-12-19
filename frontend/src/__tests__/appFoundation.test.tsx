import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { AppShell } from '../App';
import { createCommonApiClient, createSharedApiClients, SharedApiError } from '../lib/apiClient';
import { parseJwtClaims, sessionFromJwt } from '../lib/auth';
import type { AppRuntimeConfig } from '../lib/config';

function makeJwt(claims: Record<string, unknown>): string {
  const encode = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}.sig`;
}

const TEST_CONFIG: AppRuntimeConfig = {
  apiBaseUrl: 'https://api.test.local',
  notificationsBaseUrl: 'https://api.test.local',
  cognitoRegion: 'us-east-1',
  cognitoUserPoolId: 'us-east-1_test',
  cognitoClientId: 'client-123',
  cognitoDomain: '',
  cognitoRedirectUri: 'http://localhost:5173/auth/callback',
};

describe('Shared Auth & API Client Foundation', () => {
  it('parses Cognito JWT claims and rejects expired tokens', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const validToken = makeJwt({
      sub: 'user-sub-1',
      email: 'elf@northpole.org',
      name: 'Clara',
      exp: futureExp,
    });

    const claims = parseJwtClaims(validToken);
    expect(claims?.sub).toBe('user-sub-1');

    const session = sessionFromJwt(validToken);
    expect(session?.user).toEqual({
      userId: 'user-sub-1',
      displayName: 'Clara',
      email: 'elf@northpole.org',
    });

    const expiredToken = makeJwt({ sub: 'user-sub-1', exp: 1000 });
    expect(sessionFromJwt(expiredToken)).toBeNull();
  });

  it('attaches Bearer JWT token in CommonApiClient and normalizes errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'FORBIDDEN', message: 'Organizer only' },
        }),
        { status: 403 },
      ),
    );

    const client = createCommonApiClient(
      'https://api.test.local/',
      () => 'tok-123',
      fetchMock as unknown as typeof fetch,
    );

    await expect(client.get('/events')).rejects.toMatchObject({
      name: 'SharedApiError',
      status: 403,
      code: 'FORBIDDEN',
      message: 'Organizer only',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test.local/events',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer tok-123' }),
      }),
    );

    const bundle = createSharedApiClients(
      TEST_CONFIG,
      () => 'tok-123',
      fetchMock as unknown as typeof fetch,
    );
    expect(bundle.profileApi).toBeDefined();
    expect(bundle.matchingApi).toBeDefined();
    expect(bundle.wishlistApi).toBeDefined();
    expect(new SharedApiError(401, 'UNAUTHORIZED', 'Nope').status).toBe(401);
  });

  it('renders SignInGate when unauthenticated', () => {
    render(
      <MemoryRouter initialEntries={['/events']}>
        <AppShell config={TEST_CONFIG} initialSession={null} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/sign in to join your holiday exchange/i)).toBeInTheDocument();
  });
});
