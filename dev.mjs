import { spawn } from 'node:child_process';

const procs = [
  { name: 'server', args: ['--prefix', 'server', 'run', 'dev'], color: '\x1b[36m' },
  { name: 'client', args: ['--prefix', 'client', 'run', 'dev'], color: '\x1b[35m' },
];

const reset = '\x1b[0m';
const children = [];

function prefixStream(stream, label, color, target) {
  let buf = '';
  stream.on('data', (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${color}[${label}]${reset} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buf) target.write(`${color}[${label}]${reset} ${buf}\n`);
  });
}

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 300);
}

for (const p of procs) {
  const child = spawn('npm', p.args, { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  prefixStream(child.stdout, p.name, p.color, process.stdout);
  prefixStream(child.stderr, p.name, p.color, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      shutdown(code);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
