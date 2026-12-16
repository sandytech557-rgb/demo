import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

if (!isMainThread && parentPort) {
  parentPort.on('message', async ({ id, op, password, hashOrRounds }) => {
    try {
      const result =
        op === 'compare'
          ? await bcrypt.compare(password, hashOrRounds)
          : await bcrypt.hash(password, hashOrRounds);
      parentPort.postMessage({ id, result });
    } catch (err) {
      parentPort.postMessage({ id, error: err.message });
    }
  });
}

const __filename = fileURLToPath(import.meta.url);
const POOL_SIZE = Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2)));
const workers = [];
const pending = new Map();
let nextId = 1;
let rr = 0;

function getWorker() {
  if (workers.length < POOL_SIZE) {
    const w = new Worker(__filename);
    w.unref(); // Allow process to exit cleanly when idle
    w.on('message', ({ id, result, error }) => {
      const task = pending.get(id);
      if (!task) return;
      pending.delete(id);
      if (error) task.reject(new Error(error));
      else task.resolve(result);
    });
    workers.push(w);
    return w;
  }
  const w = workers[rr % workers.length];
  rr++;
  return w;
}

function dispatch(op, password, hashOrRounds) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, op, password, hashOrRounds });
  });
}

export function comparePasswordAsync(password, hash) {
  return dispatch('compare', password, hash);
}

export function hashPasswordAsync(password, rounds = 10) {
  return dispatch('hash', password, rounds);
}
