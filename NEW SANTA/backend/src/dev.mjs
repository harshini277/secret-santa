/**
 * Convenience launcher running both the local API server and Vite dev server together.
 */

import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const api = spawn(process.execPath, ['backend/src/local-server.mjs'], {
  stdio: 'inherit',
  env: { ...process.env },
});

const web = spawn(npmCmd, ['run', 'dev:web'], {
  stdio: 'inherit',
  shell: isWin,
  env: { ...process.env },
});

function shutdown() {
  if (!api.killed) api.kill('SIGTERM');
  if (!web.killed) web.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

api.on('exit', (code) => {
  if (code && code !== 0) {
    console.error(`[dev] Local API exited with code ${code}`);
    shutdown();
  }
});

web.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`[dev] Vite dev server exited with code ${code}`);
  }
  shutdown();
});
