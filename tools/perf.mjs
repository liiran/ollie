// Times the wedge visibility update and a full render in two places (the far view near the
// start, and inside the pipe), and the frame rate headless Chrome manages there.
// Headless rAF may be capped, so the render time is the number to watch.
//   node tools/perf.mjs [baseUrl]
import { parseArgs, openGame, brief } from './lib.mjs';

const { base } = parseArgs();
const game = await openGame({ base, query: '' });
try {
  const r = await game.page.evaluate(async () => {
    const o = window.__ollie;
    const gl = o.renderer.getContext();
    const out = { gpu: 'unknown' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) out.gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
    for (const [name, frac] of [['orbit', 0.02], ['tube', 0.75]]) {
      o.goto(frac);
      o.sim(0.5, { up: true });
      let t = performance.now();
      for (let i = 0; i < 200; i++) o.planet.updateVisibility(o.game.s, o.camera);
      out[`${name}_visibility_us`] = ((performance.now() - t) / 200) * 1000;
      t = performance.now();
      for (let i = 0; i < 60; i++) { o.renderer.render(o.scene, o.camera); gl.finish(); }
      out[`${name}_render_ms`] = (performance.now() - t) / 60;
      t = performance.now();
      let frames = 0;
      await new Promise((done) => {
        const tick = () => { frames++; if (performance.now() - t < 1500) requestAnimationFrame(tick); else done(); };
        requestAnimationFrame(tick);
      });
      out[`${name}_raf_fps`] = frames / 1.5;
    }
    out.drawCalls = o.renderer.info.render.calls;
    out.triangles = o.renderer.info.render.triangles;
    return out;
  });
  console.log(base, brief(r));
} finally {
  await game.close();
}
