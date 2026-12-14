// Runs the browser checks (tests/browser) against a running copy of the game, one file at a time.
//   node tools/run-checks.mjs [baseUrl] [test files...]
// The base URL is the first argument that starts with http, else $BASE, else http://localhost:5180.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib.mjs';

const { base, rest } = parseArgs();
const root = fileURLToPath(new URL('..', import.meta.url));

try {
  const r = await fetch(`${base}/`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
} catch (e) {
  console.error(`No game answering at ${base} (${e.message}). Start it with "npm run dev", or pass another URL.`);
  process.exit(2);
}

console.log(`Browser checks against ${base}`);
const files = rest.length ? rest : ['tests/browser/*.test.mjs'];
const run = spawnSync(
  process.execPath,
  ['--test', '--test-concurrency=1', '--test-reporter=spec', ...files],
  { cwd: root, stdio: 'inherit', env: { ...process.env, BASE: base } },
);
process.exit(run.status ?? 1);
