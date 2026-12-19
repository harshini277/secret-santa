import type { AuthenticatedUser } from '../types/shared';
import type { AppRuntimeConfig } from './config';

const TOKEN_STORAGE_KEY = 'secret_santa_id_token';
const PKCE_VERIFIER_KEY = 'secret_santa_pkce_verifier';

export interface AuthSession {
  token: string;
  user: AuthenticatedUser;
  expiresAt: number | null;
}

function decodeBase64Url(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return atob(padded);
}

export function parseJwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const json = decodeBase64Url(parts[1]);
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(claims: Record<string, unknown>, nowSeconds = Date.now() / 1000): boolean {
  const exp = claims.exp;
  if (typeof exp !== 'number') {
    return false;
  }
  return exp <= nowSeconds;
}

export function sessionFromJwt(token: string): AuthSession | null {
  const trimmed = token.trim();
  if (!trimmed) {
    return null;
  }
  const claims = parseJwtClaims(trimmed);
  if (!claims || isTokenExpired(claims)) {
    return null;
  }
  const sub = claims.sub;
  if (typeof sub !== 'string' || !sub.trim()) {
    return null;
  }
  const email = typeof claims.email === 'string' ? claims.email : undefined;
  const displayName =
    typeof claims.name === 'string' && claims.name.trim()
      ? claims.name.trim()
      : typeof claims['cognito:username'] === 'string'
        ? (claims['cognito:username'] as string)
        : email;

  return {
    token: trimmed,
    user: {
      userId: sub.trim(),
      displayName,
      email,
    },
    expiresAt: typeof claims.exp === 'number' ? claims.exp * 1000 : null,
  };
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const token = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) {
    return null;
  }
  const session = sessionFromJwt(token);
  if (!session) {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  }
  return session.token;
}

export function getStoredSession(): AuthSession | null {
  const token = getStoredToken();
  return token ? sessionFromJwt(token) : null;
}

export function storeAuthToken(token: string): AuthSession | null {
  const session = sessionFromJwt(token);
  if (!session || typeof window === 'undefined') {
    return null;
  }
  window.sessionStorage.setItem(TOKEN_STORAGE_KEY, session.token);
  return session;
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  window.sessionStorage.removeItem(PKCE_VERIFIER_KEY);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function buildCognitoLoginUrl(config: AppRuntimeConfig): Promise<string> {
  if (!config.cognitoDomain || !config.cognitoClientId) {
    throw new Error('Cognito Hosted UI domain and client ID must be configured.');
  }

  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = toBase64Url(randomBytes);
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  }

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = toBase64Url(new Uint8Array(digest));

  const params = new URLSearchParams({
    client_id: config.cognitoClientId,
    response_type: 'code',
    scope: 'openid email profile',
    redirect_uri: config.cognitoRedirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  return `${config.cognitoDomain}/oauth2/authorize?${params.toString()}`;
}

export async function exchangeCognitoAuthCode(
  code: string,
  config: AppRuntimeConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<AuthSession> {
  if (!config.cognitoDomain || !config.cognitoClientId) {
    throw new Error('Cognito Hosted UI domain and client ID must be configured.');
  }
  const verifier =
    typeof window !== 'undefined' ? window.sessionStorage.getItem(PKCE_VERIFIER_KEY) : null;
  if (!verifier) {
    throw new Error('Missing PKCE code verifier. Please restart sign-in.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: config.cognitoClientId,
    code,
    redirect_uri: config.cognitoRedirectUri,
    code_verifier: verifier,
  });

  const response = await fetchImpl(`${config.cognitoDomain}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Cognito token exchange failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as { id_token?: string; access_token?: string };
  const rawToken = payload.id_token || payload.access_token;
  if (!rawToken) {
    throw new Error('Cognito token response did not contain a JWT token.');
  }

  const session = storeAuthToken(rawToken);
  if (!session) {
    throw new Error('Received an invalid or expired Cognito JWT.');
  }
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  }
  return session;
}
