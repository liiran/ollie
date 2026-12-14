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
    this.shownScore = 0;
    this.lastLap = '';
  }

  // A restart: show 0 straight away instead of counting down, and drop the old pop-ups.
  reset() {
    this.shownScore = 0;
    this.points.textContent = '0';
    this.combo.textContent = '';
    this.popups.replaceChildren();
  }

  popup(title, sub = '', kind = '') {
    while (this.popups.children.length > 2) this.popups.firstChild.remove();
    const el = document.createElement('div');
    el.className = `pop ${kind}`;
    el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    this.popups.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }

  setLap(name) {
    if (name === this.lastLap) return;
    this.lastLap = name;
    this.lap.textContent = name;
    this.lap.classList.remove('flash');
    void this.lap.offsetWidth;
    this.lap.classList.add('flash');
  }

  // best = the best score of the runs before this one (0 until you have restarted once).
  update(score, combo, speed, best = 0) {
    this.shownScore += (score - this.shownScore) * 0.2;
    if (Math.abs(score - this.shownScore) < 1) this.shownScore = score;
    this.points.textContent = Math.round(this.shownScore).toLocaleString();
    this.combo.textContent = combo > 0 ? `+${combo.toLocaleString()} in the air` : '';
    this.best.textContent = best > 0 ? `best ${Math.round(Math.max(best, this.shownScore)).toLocaleString()}` : '';
    this.speedFill.style.width = `${Math.min(100, (speed / 14) * 100)}%`;
  }

  toggleHelp() {
    this.help.classList.toggle('hidden');
  }
}
