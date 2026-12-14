// Shared helpers for the tools and the browser checks: start headless Chrome, open the game,
// collect errors, and run a scenario function inside the page.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const DEFAULT_BASE = 'http://localhost:5180';

// The base URL is any argument that starts with http:// or https://, else $BASE, else 5180.
// Everything else is returned in `rest`, in order.
export function parseArgs(argv = process.argv.slice(2)) {
  const urlArg = argv.find((a) => /^https?:\/\//i.test(a));
  const rest = argv.filter((a) => a !== urlArg);
  return { base: trimBase(urlArg || process.env.BASE || DEFAULT_BASE), rest };
}

export function baseFromEnv() {
  return trimBase(process.env.BASE || DEFAULT_BASE);
}

function trimBase(url) {
  return url.replace(/\/+$/, '');
}

// Starts headless Chrome with the GPU on and a throwaway profile. close() also removes the profile.
export async function launch({ width = 1280, height = 800 } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ollie-tools-'));
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    userDataDir: profile,
    args: [`--window-size=${width},${height}`, '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
    defaultViewport: { width, height },
  });
  return {
    browser,
    async close() {
      await browser.close().catch(() => {});
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome may still hold a file */ }
    },
  };
}

// Records everything that would show up as red in the dev tools: page errors, console errors,
// failed requests and HTTP errors. Warnings are kept apart.
export function watchErrors(page) {
  const errors = [];
  const warnings = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    const type = m.type();
    if (type === 'error') errors.push(`console error: ${m.text()}`);
    else if (type === 'warn' || type === 'warning') warnings.push(`console warning: ${m.text()}`);
  });
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText || '';
    if (!why.includes('ERR_ABORTED')) errors.push(`request failed: ${r.url()} ${why}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return { errors, warnings };
}

// Opens the game and waits for the debug handle. `query` is the URL query, e.g. '?freeze'.
export async function gotoGame(page, base, query = '?freeze') {
  await page.goto(`${base}/${query}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => !!window.__ollie, { timeout: 60000 });
}

// Launches Chrome and opens the game in one go.
export async function openGame({ base = baseFromEnv(), query = '?freeze', width, height } = {}) {
  const chrome = await launch({ width, height });
  const page = await chrome.browser.newPage();
  const log = watchErrors(page);
  await gotoGame(page, base, query);
  return { ...chrome, page, log, base };
}

// Runs a self-contained scenario function (see scenarios.mjs) in the page as fn(window.__ollie, ...args).
export function runInPage(page, fn, ...args) {
  return page.evaluate(
    (src, a) => (0, eval)(`(${src})`)(window.__ollie, ...a),
    fn.toString(),
    args,
  );
}

// Puts the camera back to the default far view with no drag.
export function resetCamera(page) {
  return page.evaluate(() => {
    const r = window.__ollie.rig;
    r.zoom = 1;
    r.dragAz = 0;
    r.dragEl = 0;
  });
}

// Finds how far the player can drag the camera, using real mouse drags on the canvas.
// Returns { az: [min, max], el: [min, max] } in the rig's own units.
export async function dragLimits(page) {
  const vp = page.viewport();
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  const dx = Math.round(vp.width * 0.4);
  const dy = Math.round(vp.height * 0.4);
  const read = () => page.evaluate(() => [window.__ollie.rig.dragAz, window.__ollie.rig.dragEl]);
  async function pushTo(mx, my) {
    await resetCamera(page);
    let prev = await read();
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(cx - mx * dx, cy - my * dy);
      await page.mouse.down();
      await page.mouse.move(cx + mx * dx, cy + my * dy, { steps: 8 });
      await page.mouse.up();
      const now = await read();
      if (now[0] === prev[0] && now[1] === prev[1]) break;
      prev = now;
    }
    return prev;
  }
  const right = await pushTo(1, 0);
  const left = await pushTo(-1, 0);
  const down = await pushTo(0, 1);
  const up = await pushTo(0, -1);
  await resetCamera(page);
  const az = [Math.min(right[0], left[0]), Math.max(right[0], left[0])];
  const el = [Math.min(down[1], up[1]), Math.max(down[1], up[1])];
  return { az, el };
}

// JSON with every fractional number cut to two decimals, for short log lines.
export function brief(x) {
  return JSON.stringify(x, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(2) : v));
}
