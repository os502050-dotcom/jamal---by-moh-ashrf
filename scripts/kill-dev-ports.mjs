/**
 * Frees dev server ports before `npm run dev` (Windows-friendly).
 */
import { execSync } from 'node:child_process';

const PORT = String(process.env.PORT || 3000);
const HMR_PORT = String(process.env.VITE_HMR_PORT || 24678);
const SERVER_V2_PORT = String(process.env.SERVER_V2_PORT || 4000);
// server.ts now runs beside Vite on its own port so /api can be proxied to it.
const API_PORT = String(process.env.API_PORT || 4100);

function run(command) {
  try {
    return execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

function killPid(pid) {
  if (!pid || pid === '0' || pid === String(process.pid)) return;
  try {
    execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore' });
    console.info(`[kill-dev-ports] stopped PID ${pid}`);
  } catch {
    // already gone
  }
}

function killListeningPids(port) {
  const output = run(`netstat -ano | findstr ":${port}" | findstr "LISTENING"`);
  const pids = new Set();
  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const pid = trimmed.split(/\s+/).pop();
    if (pid && /^\d+$/.test(pid)) pids.add(pid);
  }
  for (const pid of pids) killPid(pid);
}

function killServerTsProcesses() {
  const output = run(
    'wmic process where "name=\'node.exe\'" get ProcessId,CommandLine /format:csv'
  );
  for (const line of output.split(/\r?\n/)) {
    if (!line.includes('server.ts')) continue;
    const parts = line.split(',');
    const pid = parts[parts.length - 1]?.trim();
    if (pid && /^\d+$/.test(pid)) killPid(pid);
  }
}

killListeningPids(PORT);
killListeningPids(HMR_PORT);
killListeningPids(SERVER_V2_PORT);
killListeningPids(API_PORT);
killServerTsProcesses();

// brief pause so Windows releases sockets
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
