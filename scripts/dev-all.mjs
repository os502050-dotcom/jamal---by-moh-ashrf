// Runs the Vite frontend and the server-v2 backend together.
// Without this, `npm run dev` starts the frontend alone and every /api/v2 request
// fails with a 500 from the Vite proxy because nothing is listening on port 4000.
import { spawn } from 'node:child_process';

// Node refuses to spawn .cmd shims directly on Windows (EINVAL since the 20.12
// security fix), so npm has to go through a shell there.
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

const targets = [
  { name: 'web', color: '\x1b[36m', script: 'dev:frontend' },
  { name: 'api', color: '\x1b[35m', script: 'dev:api' },
];

const children = [];
let shuttingDown = false;

const shutdown = code => {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.killed || child.pid === undefined) continue;
    // Through a shell the child is cmd.exe; vite/tsx are its grandchildren and
    // survive a plain kill, so take the whole tree down on Windows.
    if (isWindows) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  }
  process.exitCode = code;
};

for (const target of targets) {
  // Node warns when an args array is combined with shell:true. The script
  // names are fixed constants here, so pass one command string instead — same
  // behaviour, without the deprecation notice on every start.
  const child = isWindows
    ? spawn(`${npm} run ${target.script}`, { stdio: ['ignore', 'pipe', 'pipe'], shell: true })
    : spawn(npm, ['run', target.script], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);

  const prefix = `${target.color}[${target.name}]\x1b[0m `;
  const relay = stream => {
    stream.setEncoding('utf8');
    let buffer = '';
    stream.on('data', chunk => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) process.stdout.write(prefix + line + '\n');
    });
  };
  relay(child.stdout);
  relay(child.stderr);

  child.on('exit', code => {
    if (!shuttingDown) {
      process.stdout.write(`${prefix}exited with code ${code}\n`);
      shutdown(code ?? 1);
    }
  });
}

process.once('SIGINT', () => shutdown(0));
process.once('SIGTERM', () => shutdown(0));
