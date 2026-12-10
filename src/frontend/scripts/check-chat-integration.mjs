/* global process, console */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer as createSocketServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const socket = createSocketServer();
await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
const backendPort = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const backendUrl = `http://127.0.0.1:${backendPort}`;
const python = process.env.PYTHON_BIN || `${root}.venv/bin/python`;
let startupError;
const backend = spawn(python, [`${root}src/tests/chat_fixture.py`, String(backendPort)], {
  cwd: root,
  env: { ...process.env, PYTHONPATH: `${root}src`, GROQ_API_KEY: '' },
  stdio: ['ignore', 'ignore', 'pipe']
});
backend.on('error', (error) => { startupError = error; });
let diagnostics = '';
backend.stderr.on('data', (data) => { diagnostics += String(data); });
const viteCache = await mkdtemp(join(tmpdir(), 'open-city-chat-check-'));
let vite;
try {
  let healthy = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (startupError) throw startupError;
    try { healthy = (await fetch(`${backendUrl}/api/health`)).ok; } catch { /* Wait for fixture startup. */ }
    if (healthy) break;
    if (backend.exitCode !== null) throw new Error(`Backend fixture exited: ${diagnostics}`);
    await setTimeout(100);
  }
  assert.ok(healthy, `Backend fixture did not start: ${diagnostics}`);
  process.env.OPEN_CITY_API_TARGET = backendUrl;
  vite = await createServer({ cacheDir: viteCache, server: { host: '127.0.0.1', port: 0 }, optimizeDeps: { noDiscovery: true, include: [] } });
  await vite.listen();
  const frontendPort = vite.httpServer.address().port;
  const { apiClient } = await vite.ssrLoadModule('/src/api/client.ts');
  const { sendChatMessage, ChatRequestError } = await vite.ssrLoadModule('/src/api/chat.ts');
  apiClient.defaults.baseURL = `http://127.0.0.1:${frontendPort}/api`;
  const send = (message, session_id = 'integration-one', user_role = 'citizen') => sendChatMessage({ message, session_id, user_role });
  assert.match((await send('Hello')).reply, /^citizen: 1 turn/);
  assert.match((await send('Continue', 'integration-one', 'urban_planner')).reply, /^planner: 2 turn/);
  assert.match((await send('Separate session', 'integration-two', 'delivery_driver')).reply, /^driver: 1 turn/);
  await assert.rejects(() => send('simulate provider failure'), (error) => error instanceof ChatRequestError && error.unavailable);
  assert.match((await send('Recovered', 'integration-one', 'urban_planner')).reply, /^planner: 3 turn/);
  assert.equal((await send('Demo status')).demo_data, true);
  console.log('PASS: real Axios → Vite proxy → FastAPI → chat service; sessions, roles, provider failure and recovery.');
} finally {
  if (vite) await vite.close();
  backend.kill('SIGTERM');
  await rm(viteCache, { recursive: true, force: true });
}
