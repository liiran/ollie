// On-screen text: score, best run, trick pop-ups, lap name, speed and the controls card.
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
    this.popups.replaceChildren();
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
    el.remove();
    while (this.popups.children.length > 1) this.popups.firstChild.remove();
    this.popups.appendChild(el);
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(el.popTimer);
    el.popTimer = setTimeout(() => el.remove(), 1700);
  }

  setLap(name) {
    if (name === this.lastLap) return;
    this.lastLap = name;
    this.lap.textContent = name;
    this.lap.classList.remove('flash');
    void this.lap.offsetWidth;
    this.lap.classList.add('flash');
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
    this.combo.textContent = combo > 0 ? `+${combo.toLocaleString()} in the air` : '';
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
