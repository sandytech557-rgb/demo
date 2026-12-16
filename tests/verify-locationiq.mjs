import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');

async function startServer(port, extraEnv = {}) {
  const proc = spawn('node', ['index.js'], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(port), ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  proc.stdout.on('data', (d) => (logs += d.toString()));
  proc.stderr.on('data', (d) => (logs += d.toString()));

  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return { proc, getLogs: () => logs };
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  proc.kill('SIGTERM');
  throw new Error(`Server on port ${port} failed to start`);
}

async function main() {
  const port1 = 5012;
  const srv1 = await startServer(port1);
  try {
    const BASE = `http://127.0.0.1:${port1}/api`;
    const prov = await fetch(`${BASE}/location/provider`).then((r) => r.json());
    const rev = await fetch(`${BASE}/location/reverse?lat=28.545&lng=77.1926`).then((r) => r.json());
    const fwd = await fetch(`${BASE}/location/resolve?city=Jaipur&pinCode=302017`).then((r) => r.json());
    const auto = await fetch(`${BASE}/colleges/search?q=Amrita`).then((r) => r.json());
    const badPin = await fetch(`${BASE}/location/resolve?pinCode=1234`).then((r) => r.status);
    const badCoords = await fetch(`${BASE}/location/reverse?lat=999&lng=77`).then((r) => r.status);

    const serialized = JSON.stringify({ prov, rev, fwd, auto });
    const keyLeaked = serialized.includes('pk.');

    console.log(
      JSON.stringify(
        {
          provider: prov.provider,
          reverseGeocode: rev.location,
          forwardGeocode: fwd.location,
          autocompleteCount: auto.colleges?.length || 0,
          autocompleteSample: auto.colleges?.[0] || null,
          badPinStatus: badPin,
          badCoordsStatus: badCoords,
          apiKeyLeakedInResponse: keyLeaked,
        },
        null,
        2
      )
    );
  } finally {
    srv1.proc.kill('SIGTERM');
  }

  // Test graceful fallback when LocationIQ key is invalid
  const port2 = 5013;
  const srv2 = await startServer(port2, { LOCATIONIQ_API_KEY: 'invalid_test_key_123' });
  try {
    const BASE2 = `http://127.0.0.1:${port2}/api`;
    const revFallback = await fetch(`${BASE2}/location/reverse?lat=28.6139&lng=77.209`).then((r) => r.json());
    const fwdFallback = await fetch(`${BASE2}/location/resolve?city=Jaipur&pinCode=302017`).then((r) => r.json());
    console.log(
      JSON.stringify(
        {
          invalidKeyFallbackReverseSource: revFallback.location?.source,
          invalidKeyFallbackForwardSource: fwdFallback.location?.source,
        },
        null,
        2
      )
    );
  } finally {
    srv2.proc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
