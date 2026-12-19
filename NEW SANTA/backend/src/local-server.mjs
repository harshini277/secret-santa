/**
 * Local development HTTP server executing the exact same routes.mjs logic
 * as AWS Lambda, using zero external runtime dependencies.
 *
 * Explicitly runs in AUTH_MODE=local & DATA_STORE=local for offline dev/testing.
 */

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { createLocalStore } from './store.mjs';
import { handleApiRequest } from './routes.mjs';

const PORT = Number(process.env.LOCAL_API_PORT || 4000);
const DB_PATH = process.env.LOCAL_DB_PATH || '.data/local-db.json';

process.env.AUTH_MODE = 'local';
process.env.DATA_STORE = 'local';

const store = createLocalStore({ filePath: DB_PATH });
const localJwtSecret =
  process.env.LOCAL_JWT_SECRET || store.getOrSetJwtSecret(() => randomBytes(32).toString('hex'));

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', async () => {
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const response = await handleApiRequest(
      {
        method: req.method,
        path: req.url || '/',
        headers: req.headers,
        body: rawBody || undefined,
      },
      {
        store,
        localJwtSecret,
        allowedOrigin: '*',
      },
    );
    res.writeHead(response.statusCode, response.headers);
    res.end(response.body);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(
    `[local-api] Secret Santa, Sorted LOCAL DEV API listening on http://127.0.0.1:${PORT}/api`,
  );
  console.log(`[local-api] Auth mode: LOCAL (not AWS Cognito) | Store: ${DB_PATH}`);
});
