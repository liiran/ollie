// Takes screenshots of named moments in the game.
//   node tools/shoot.mjs <outDir> [names|all] [baseUrl]
// names is a comma-separated list, e.g. orbit,tube2. Screenshots never go inside the repo.
// W and H (env) set the window size, default 1280 x 800.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, openGame, resetCamera, brief } from './lib.mjs';

// Each scenario gets the page's window.__ollie and must be self-contained.
const scenarios = {
  orbit: (o) => { o.goto(0.02); o.sim(2.5, {}); },
  push: (o) => { o.gotoS(o.L * 0.02); o.sim(3, { up: true }); },
  ollie: (o) => {
    o.gotoS(o.L * 0.05); o.sim(1.5, { up: true }); o.sim(0.3, { space: true });
    o.sim(0.2, {}, ['spaceUp']); o.sim(0.12, {}, ['kick']);
  },
  chase: (o) => { o.rig.zoom = 0; o.gotoS(o.L * 0.08); o.sim(1.5, { up: true }); },
  approach: (o) => { o.gotoS(o.tube.s0 - 30); o.sim(1.6, { up: true }); },
  mouth: (o) => { o.gotoS(o.tube.s0 - 9); o.sim(0.4, { up: true }); },
  tube1: (o) => { o.gotoS(o.tube.s0 + 12); o.sim(1.0, { up: true }); },
  tube2: (o) => { o.gotoS(o.tube.s0 + 30); o.sim(1.2, { right: true, up: true }); },
  tube3: (o) => { o.gotoS(o.tube.s0 + 45); o.sim(1.0, { left: true }); },
  exit: (o) => { o.gotoS(o.tube.s1 - 9); o.sim(0.9, { up: true }); },
  launch: (o) => { o.gotoS(o.tube.s1 - 6); o.sim(1.25, { up: true }); },
  flight: (o) => { o.gotoS(o.tube.s1 - 6); o.sim(1.9, { up: true }); },
  pullback: (o) => { o.gotoS(o.tube.s1 - 6); o.sim(3.6, { up: true }); },
};

const { base, rest } = parseArgs();
const [outArg, which = 'all'] = rest;
if (!outArg) {
  console.error(`usage: node tools/shoot.mjs <outDir> [${Object.keys(scenarios).join(',')}|all] [baseUrl]`);
  process.exit(2);
}
const out = path.resolve(outArg);
const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
if ((out + path.sep).toLowerCase().startsWith(repo.toLowerCase() + path.sep)) {
  console.error(`${out} is inside the repo; put screenshots somewhere else`);
  process.exit(2);
}
const names = which === 'all' ? Object.keys(scenarios) : which.split(',');
const unknown = names.filter((n) => !scenarios[n]);
if (unknown.length) {
  console.error(`unknown scenario(s): ${unknown.join(', ')}`);
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });

const width = Number(process.env.W || 1280);
const height = Number(process.env.H || 800);
const game = await openGame({ base, width, height });
const { page } = game;
try {
  for (const n of names) {
    const t0 = Date.now();
    await resetCamera(page); // so one scenario's zoom or drag does not leak into the next
    const info = await page.evaluate((src) => {
      (0, eval)(`(${src})`)(window.__ollie);
      return window.__ollie.info();
    }, scenarios[n].toString());
    await new Promise((r) => setTimeout(r, 400));
    const file = path.join(out, `${n}.png`);
    await page.screenshot({ path: file });
    console.log(n, brief(info), `${Date.now() - t0} ms`, file);
  }
  console.log(game.log.errors.length ? game.log.errors.join('\n') : 'no console errors');
} finally {
  await game.close();
}
