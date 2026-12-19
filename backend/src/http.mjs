/**
 * Shared HTTP utilities, CORS headers, error type, and input validators.
 */

export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details = undefined) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function buildCorsHeaders(allowedOrigin = '*') {
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
}

export function jsonResponse(status, body, allowedOrigin = '*') {
  return {
    statusCode: status,
    headers: buildCorsHeaders(allowedOrigin),
    body: JSON.stringify(body),
  };
}

export function errorResponse(err, allowedOrigin = '*') {
  if (err instanceof HttpError) {
    const payload = {
      error: err.message,
      code: err.code,
    };
    if (err.details !== undefined) {
      payload.details = err.details;
    }
    return jsonResponse(err.status, payload, allowedOrigin);
  }
  console.error('[api] Unexpected error:', err);
  return jsonResponse(
    500,
    { error: 'An unexpected server error occurred.', code: 'INTERNAL_ERROR' },
    allowedOrigin,
  );
}

export function parseJsonBody(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === 'object') return rawBody;
  try {
    const parsed = JSON.parse(rawBody);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'Request body must be a JSON object.', 'INVALID_JSON');
    }
    return parsed;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'Invalid JSON request body.', 'INVALID_JSON');
  }
}

export function cleanString(value, { field, min = 0, max = 200, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `${field} is required.`, 'VALIDATION_ERROR');
    return '';
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string.`, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    throw new HttpError(400, `${field} is required.`, 'VALIDATION_ERROR');
  }
  if (trimmed.length < min) {
    throw new HttpError(400, `${field} must be at least ${min} characters.`, 'VALIDATION_ERROR');
  }
  if (trimmed.length > max) {
    throw new HttpError(400, `${field} must be at most ${max} characters.`, 'VALIDATION_ERROR');
  }
  return trimmed;
}

export function cleanEmail(value) {
  const email = cleanString(value, { field: 'Email', min: 5, max: 160, required: true }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Please enter a valid email address.', 'VALIDATION_ERROR');
  }
  return email;
}

export function cleanOptionalUrl(value, field = 'URL') {
  const raw = cleanString(value, { field, max: 500, required: false });
  if (!raw) return '';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new HttpError(400, `${field} must be a valid URL starting with https:// or http://.`, 'VALIDATION_ERROR');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new HttpError(400, `${field} must use https:// or http://.`, 'VALIDATION_ERROR');
  }
  return parsed.toString();
}

export function cleanPositiveNumber(value, { field, min = 1, max = 1000000 }) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new HttpError(400, `${field} must be a number between ${min} and ${max}.`, 'VALIDATION_ERROR');
  }
  return Math.round(num * 100) / 100;
}

export function cleanIsoDate(value, field = 'Exchange date') {
  const raw = cleanString(value, { field, required: true, max: 40 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new HttpError(400, `${field} must be formatted as YYYY-MM-DD.`, 'VALIDATION_ERROR');
  }
  const date = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new HttpError(400, `${field} is not a valid calendar date.`, 'VALIDATION_ERROR');
  }
  return raw;
}
