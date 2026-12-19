/**
 * AWS Lambda handler entrypoint (HTTP API Gateway v2 payload format).
 */

import { createStoreFromEnv } from './store.mjs';
import { handleApiRequest } from './routes.mjs';

let cachedStore = null;

async function getStore() {
  if (!cachedStore) {
    cachedStore = await createStoreFromEnv();
  }
  return cachedStore;
}

export async function handler(event) {
  const store = await getStore();
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
  const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET';
  const path = event?.rawPath || event?.path || '/';

  return handleApiRequest(
    {
      method,
      path,
      headers: event?.headers || {},
      body: event?.isBase64Encoded && event?.body
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event?.body,
    },
    { store, allowedOrigin },
  );
}
