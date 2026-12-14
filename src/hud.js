// On-screen text: score, best run, trick pop-ups, lap name, speed and the controls card.
import { lapTheme, LAP_DEMO } from './lapbadge.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.points = $('points');
    this.combo = $('combo');
    this.best = $('best');
    this.popups = $('popups');
    this.lap = $('lap');
    this.speedFill = $('speedfill');
    this.help = $('help');
    this.helpPill = $('helppill');
    this.airEl = $('air');
    this.airKey = '';
    this.airWired = false; // true once main.js feeds setAir; then the strip replaces the "+N in the air" line
    this.ollies = 0;
    this.inOllieAir = false;
    this.trickLanded = false;
    this.shownScore = 0;
    this.shownBest = 0;
    this.showBest = false;
    this.lastLap = '';
    this.initHelp();
  }

  // The controls card. A first visit shows the full card until the player has pushed, ollied and
  // landed once (or 15 s after their first key), then it shrinks to a small "H controls" pill.
  // H swaps card and pill, and the choice is remembered, so a returning player starts with the pill.
  // While the card is up it steps aside during the automatic close-up (the pipe and the big jump).
  initHelp() {
    const saved = readStore('ollie.help');
    this.helpMode = saved === 'pill' ? 'pill' : 'card';
    this.learning = !saved; // first visit: the card goes away by itself once the basics are done
    this.pushed = false;
    this.ollieAt = 0;
    this.firstKeyAt = 0;
    this.closeHidden = false;
    this.wasClose = false;
    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      if (!this.firstKeyAt) this.firstKeyAt = performance.now();
      if (ev.code === 'KeyW' || ev.code === 'ArrowUp') this.pushed = true;
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.code === 'Space' && this.pushed && !this.ollieAt) this.ollieAt = performance.now();
    });
    this.showHelp();
  }

  setHelpMode(mode) {
    this.helpMode = mode;
    this.learning = false;
    this.closeHidden = false;
    writeStore('ollie.help', mode);
    this.showHelp();
  }

  showHelp() {
    const card = this.helpMode === 'card' && !this.closeHidden;
    this.help.classList.toggle('hidden', !card);
    this.helpPill.classList.toggle('hidden', card);
  }

  // autoClose: true while the camera is in its automatic close-up (the pipe and the big jump).
  // A close view the player picked with C or the wheel does not count, so H still opens the card there.
  updateHelp(autoClose) {
    const now = performance.now();
    // an ollie is in the air for well under a second, so 1 s after letting go of Space counts as landed
    if (this.learning && ((this.ollieAt && now - this.ollieAt > 1000) || (this.firstKeyAt && now - this.firstKeyAt > 15000))) {
      this.setHelpMode('pill');
    }
    if (autoClose !== this.wasClose) {
      this.wasClose = autoClose;
      this.closeHidden = autoClose && this.helpMode === 'card';
      this.showHelp();
    }
  }

  // A restart: show 0 straight away instead of counting down, and drop the old pop-ups.
  // From now on the best run shows under the score.
  reset() {
    this.showBest = true;
    this.shownScore = 0;
    this.points.textContent = '0';
    this.combo.textContent = '';
    this.popups.querySelectorAll('.pop').forEach((el) => el.remove());
    this.setAir(null);
  }

  // The air strip (D25), in the pop-up spot nearest the skater. The rule it teaches:
  // yellow ring = still going, green tick = safe to land.
  //  - Space held on the ground: a bar filling with the ollie charge (hold longer = higher).
  //  - In the air after an ollie, nothing going yet: a key hint, for the first 5 ollies or until a trick is clean.
  //  - One chip per trick this air (at most 3, oldest drop off the left), with a ring filling as it goes; the chip goes
  //    green with a tick once that trick would land clean. Then what landing now pays.
  //  - A key waiting for the flip that is turning: a grey chip at the end (info.waiting = its name).
  //  - A trick key the game ignored (not enough air left to finish it): a small grey line under the chips,
  //    "heelflip: too late" (info.refusedName), for a moment.
  // When you land the strip clears and the score pop-up appears in the same place.
  // info = game.airInfo(), every frame from main.js (null hides it):
  //   { charge 0..1, air, canFlip, chips: [{ name, p 0..1, ok }], pts, refused, refusedName?, waiting? }
  setAir(info) {
    if (info) this.airWired = true;
    const chips = info && info.air ? (info.chips || []).slice(-3) : [];
    // count the player's airs in which flips work, for the hint. Only once they have pressed a key: idle
    // auto-play (and its automatic backflip) must not use the hint up before anyone is playing.
    const playing = !!this.firstKeyAt;
    const ollieAir = !!(info && info.air && info.canFlip) && playing;
    if (ollieAir && !this.inOllieAir) this.ollies++;
    this.inOllieAir = ollieAir;
    if (playing && chips.some((c) => c.ok)) this.trickLanded = true;
    const refused = !!(info && info.air && info.refused);
    // a refused key gets its own small grey line under the chips, naming the trick ("heelflip: too late"),
    // so it never reads as if a green trick was late
    const note = refused ? (info.refusedName ? `${String(info.refusedName).toLowerCase()}: too late` : 'too late') : '';
    // a key heard but waiting for the flip that is turning: a grey chip at the end
    const waiting = info && info.air && info.waiting ? String(info.waiting) : '';

    let kind = '';
    if (chips.length || waiting) kind = 'chips';
    else if (refused) kind = 'refused';
    else if (ollieAir && this.ollies <= 5 && !this.trickLanded) kind = 'hint';
    else if (info && !info.air && info.charge >= 0.25) kind = 'charge';

    const key = kind === 'chips'
      ? `chips|${chips.map((c) => `${c.name}:${c.ok ? 1 : 0}`).join('|')}|${info.pts > 0}|${waiting}|${note}`
      : `${kind}|${note}`;
    if (key !== this.airKey) {
      this.airKey = key;
      this.airEl.classList.toggle('hidden', !kind);
      // smaller as the chain grows
      const n = chips.length + (waiting ? 1 : 0);
      this.airEl.style.setProperty('--k', n >= 3 ? 0.92 : 1);
      const noteHtml = note ? `<span class="note">${note}</span>` : '';
      if (kind === 'chips') {
        this.airEl.innerHTML = chips.map((c) => `<span class="chip${c.ok ? ' ok' : ''}"><span class="ring"></span>${c.name}</span>`).join('')
          + (waiting ? `<span class="chip wait"><span class="ring"></span>${waiting}</span>` : '')
          + (info.pts > 0 ? '<span class="pts"></span>' : '')
          + noteHtml;
      } else if (kind === 'refused') {
        this.airEl.innerHTML = noteHtml;
      } else if (kind === 'hint') {
        this.airEl.innerHTML = '<span class="hint"><span><kbd>W</kbd><kbd>S</kbd><kbd>A</kbd><kbd>D</kbd>flip</span>'
          + '<span><kbd>Q</kbd><kbd>E</kbd>spin</span><span><kbd>F</kbd>backflip</span></span>';
      } else if (kind === 'charge') {
        this.airEl.innerHTML = '<span class="charge"><i></i></span>';
      } else {
        this.airEl.replaceChildren();
      }
    }
    // the parts that change every frame: ring fills, points, charge
    if (kind === 'chips') {
      const rings = this.airEl.querySelectorAll('.chip:not(.wait)');
      chips.forEach((c, i) => rings[i].style.setProperty('--p', Math.max(0, Math.min(1, c.p ?? 1)).toFixed(3)));
      const pts = this.airEl.querySelector('.pts');
      if (pts) pts.textContent = `+${Math.round(info.pts).toLocaleString()}`;
    } else if (kind === 'charge') {
      const bar = this.airEl.firstChild;
      const c = Math.min(1, info.charge);
      bar.style.setProperty('--p', c.toFixed(3));
      bar.classList.toggle('full', c >= 1);
    }
  }

  // Shows a pop-up and returns a handle. handle.update(sub, title?) rewrites that same pop-up and
  // plays it again, so a grind can say "grinding…" and then "+240" in one pop-up, not two.
  popup(title, sub = '', kind = '') {
    const el = document.createElement('div');
    el.className = `pop ${kind}`;
    const handle = {
      update: (nextSub = '', nextTitle = title) => {
        title = nextTitle;
        this.showPop(el, title, nextSub);
        return handle;
      },
    };
    this.showPop(el, title, sub);
    return handle;
  }

  // (Re)fills a pop-up, puts it at the bottom of the stack and starts its animation and timer over.
  showPop(el, title, sub) {
    el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    // one line; a chain gets a little smaller the more tricks it names, the big jump a little bigger
    const n = String(title).split(' + ').length;
    el.style.setProperty('--k', el.classList.contains('big') ? 1.15 : n >= 3 ? 0.86 : n === 2 ? 0.93 : 1);
    el.remove();
    // the air line (#air) stays the last child, in the slot nearest the skater; pop-ups stack above it
    const pops = this.popups.querySelectorAll('.pop');
    for (let i = 0; i < pops.length - 1; i++) pops[i].remove();
    this.popups.insertBefore(el, this.airEl);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(el.popTimer);
    el.popTimer = setTimeout(() => el.remove(), 1100);
  }

  // The lap's small drawing beside the wordmark (lapbadge.js, style.css); the name itself isn't shown.
  // A new lap swaps the look with a short themed transition. ?lapdemo cycles the three looks.
  setLap(name) {
    if (this.lapDemo === undefined) {
      this.lapDemo = new URLSearchParams(location.search).has('lapdemo');
      if (this.lapDemo) {
        let i = 0;
        const next = () => { this.showLap(LAP_DEMO[i++ % LAP_DEMO.length]); };
        next();
        setInterval(next, 2400);
      }
    }
    if (this.lapDemo) return;
    this.showLap(name);
  }

  showLap(name) {
    if (name === this.lastLap) return;
    const first = !this.lastLap;
    this.lastLap = name;
    const theme = lapTheme(name);
    this.lap.dataset.lap = theme.key;
    this.lap.setAttribute('aria-label', name);
    this.lap.title = name; // just the drawing on screen; the name is for hover and screen readers
    this.lap.innerHTML = `<span class="lapart" aria-hidden="true">${theme.art}</span>`;
    if (first) return;
    this.lap.classList.remove('swap');
    void this.lap.offsetWidth;
    this.lap.classList.add('swap');
  }

  // best = the best score of any run so far, this one included. autoClose = the camera is in its
  // automatic close-up (main.js: autoOrbit(game.s) < 0.5); the controls card steps aside then.
  update(score, combo, speed, best = 0, autoClose = false) {
    this.updateHelp(!!autoClose);
    this.shownScore += (score - this.shownScore) * 0.2;
    if (Math.abs(score - this.shownScore) < 1) this.shownScore = score;
    this.shownBest += (best - this.shownBest) * 0.2;
    if (Math.abs(best - this.shownBest) < 1) this.shownBest = best;
    this.points.textContent = Math.round(this.shownScore).toLocaleString();
    // once the air strip is fed it shows the in-air points by the skater, so this corner line goes
    this.combo.textContent = combo > 0 && !this.airWired ? `+${combo.toLocaleString()} in the air` : '';
    this.best.textContent = this.showBest && best > 0 ? `best ${Math.round(this.shownBest).toLocaleString()}` : '';
    // full at the top pushing speed on flat ground (about 8.4 m/s); the pipe and the big jump go past it
    this.speedFill.style.width = `${Math.min(100, (Math.abs(speed) / 9) * 100)}%`;
  }

  // H: card to pill, or pill to card (also during the close-up, where the card had stepped aside).
  toggleHelp() {
    const cardShown = this.helpMode === 'card' && !this.closeHidden;
    this.setHelpMode(cardShown ? 'pill' : 'card');
  }
}

function readStore(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeStore(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode: just don't remember */ }
}
