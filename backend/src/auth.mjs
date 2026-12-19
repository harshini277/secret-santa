/**
 * Authentication helpers:
 * - In AWS mode (AUTH_MODE=cognito): verifies Amazon Cognito ID JWTs using aws-jwt-verify.
 * - In Local Dev Mode (AUTH_MODE=local): hashes passwords with scrypt + random salt and
 *   signs/verifies HS256 JWTs for local development only (blocked inside AWS Lambda).
 */

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.mjs';

let cognitoVerifier = null;
let ephemeralLocalSecret = null;

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function getAuthMode() {
  const configured = (process.env.AUTH_MODE || 'local').toLowerCase();
  if (configured === 'local' && process.env.AWS_LAMBDA_FUNCTION_NAME) {
    throw new Error('AUTH_MODE=local is forbidden inside AWS Lambda. Configure Cognito.');
  }
  return configured === 'cognito' ? 'cognito' : 'local';
}

function getLocalJwtSecret(overrideSecret) {
  if (overrideSecret) return overrideSecret;
  if (process.env.LOCAL_JWT_SECRET) return process.env.LOCAL_JWT_SECRET;
  if (!ephemeralLocalSecret) {
    ephemeralLocalSecret = randomBytes(32).toString('hex');
  }
  return ephemeralLocalSecret;
}

export function hashLocalPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyLocalPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return timingSafeEqual(derived, original);
}

export function signLocalJwt(payload, { secret, expiresInSeconds = 60 * 60 * 24 * 7 } = {}) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iss: 'secret-santa-sorted-local-dev',
      iat: now,
      exp: now + expiresInSeconds,
    }),
  );
  const signingInput = `${header}.${body}`;
  const sig = createHmac('sha256', getLocalJwtSecret(secret)).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifyLocalJwt(token, { secret } = {}) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new HttpError(401, 'Invalid authentication token.', 'UNAUTHORIZED');
  }
  const [header, body, sig] = parts;
  const signingInput = `${header}.${body}`;
  const expectedSig = base64UrlEncode(
    createHmac('sha256', getLocalJwtSecret(secret)).update(signingInput).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new HttpError(401, 'Authentication token signature is invalid.', 'UNAUTHORIZED');
  }
  let claims;
  try {
    claims = JSON.parse(base64UrlDecode(body));
  } catch {
    throw new HttpError(401, 'Malformed authentication token.', 'UNAUTHORIZED');
  }
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== 'secret-santa-sorted-local-dev') {
    throw new HttpError(401, 'Unexpected token issuer.', 'UNAUTHORIZED');
  }
  if (!claims.exp || now >= claims.exp) {
    throw new HttpError(401, 'Your session has expired. Please sign in again.', 'TOKEN_EXPIRED');
  }
  if (!claims.sub || !claims.email) {
    throw new HttpError(401, 'Incomplete authentication claims.', 'UNAUTHORIZED');
  }
  return {
    userId: String(claims.sub),
    email: String(claims.email).toLowerCase(),
    name: String(claims.name || claims.email.split('@')[0]),
    authMode: 'local',
  };
}

async function getCognitoVerifier() {
  if (cognitoVerifier) return cognitoVerifier;
  const userPoolId = process.env.COGNITO_USER_POOL_ID;
  const clientId = process.env.COGNITO_CLIENT_ID;
  if (!userPoolId || !clientId) {
    throw new Error('COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID must be set for AUTH_MODE=cognito.');
  }
  const { CognitoJwtVerifier } = await import('aws-jwt-verify');
  cognitoVerifier = CognitoJwtVerifier.create({
    userPoolId,
    tokenUse: 'id',
    clientId,
  });
  return cognitoVerifier;
}

export async function authenticateRequest(headers = {}, { localJwtSecret } = {}) {
  const authHeader = headers.authorization || headers.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Authentication required. Please sign in.', 'UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new HttpError(401, 'Authentication token missing.', 'UNAUTHORIZED');
  }

  const mode = getAuthMode();
  if (mode === 'local') {
    return verifyLocalJwt(token, { secret: localJwtSecret });
  }

  try {
    const verifier = await getCognitoVerifier();
    const claims = await verifier.verify(token);
    return {
      userId: String(claims.sub),
      email: String(claims.email || '').toLowerCase(),
      name: String(claims.name || (claims.email ? String(claims.email).split('@')[0] : 'Friend')),
      authMode: 'cognito',
    };
  } catch (err) {
    console.warn('[auth] Cognito token verification failed:', err?.message || err);
    throw new HttpError(401, 'Invalid or expired Cognito session. Please sign in again.', 'UNAUTHORIZED');
  }
}
