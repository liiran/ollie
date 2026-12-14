// The lap name next to the wordmark, with a small drawing for each lap (inline SVG, no image files).
// The colours and motion live in style.css under #lap[data-lap=...].

const MEADOW = `
<svg viewBox="0 0 24 24" class="sway">
  <path d="M7 22C7 16 5.6 12.6 3 9.6C6.4 11.6 8.4 15.4 8.8 22Z" fill="#5fbf3e"/>
  <path d="M10.6 22C10.8 15 11.8 9.6 14.2 4.6C14.6 10.6 13.4 16 12.6 22Z" fill="#8fdc5a"/>
  <path d="M14.6 22C15 18.2 16.6 15.2 20 13C18.2 16 17.2 19 16.6 22Z" fill="#6fce48"/>
  <g class="bloom" transform="translate(18.4 6.6)">
    <circle r="1.7" cy="-2" fill="#fff6fa"/><circle r="1.7" cx="1.9" cy="-0.6" fill="#fff6fa"/>
    <circle r="1.7" cx="1.2" cy="1.6" fill="#fff6fa"/><circle r="1.7" cx="-1.2" cy="1.6" fill="#fff6fa"/>
    <circle r="1.7" cx="-1.9" cy="-0.6" fill="#fff6fa"/><circle r="1.3" fill="#ffd84a"/>
  </g>
</svg>`;

const AUTUMN = `
<svg viewBox="0 0 24 24" class="drift">
  <path d="M12 1.6L13.6 5.6L16 4.6L15.4 8L18.6 7.4L17.4 9.8L20.2 11L15.8 14L16.6 16L12.6 15.3L12.6 21.6L11.4 21.6
    L11.4 15.3L7.4 16L8.2 14L3.8 11L6.6 9.8L5.4 7.4L8.6 8L8 4.6L10.4 5.6Z" fill="#f08a2c"/>
  <path d="M12 5.5V15.6M12 10.4L15.6 8.6M12 10.4L8.4 8.6M12 13L15 12.6M12 13L9 12.6" stroke="#c4561a" stroke-width="0.7"
    stroke-linecap="round" fill="none"/>
</svg>
<svg viewBox="0 0 24 24" class="drift2">
  <path d="M12 3C16 6 17 11 12 20C7 11 8 6 12 3Z" fill="#ffc15a"/>
  <path d="M12 5V19" stroke="#d98a2a" stroke-width="0.9" stroke-linecap="round"/>
</svg>`;

const PIPE = `
<svg viewBox="0 0 24 24" class="beam">
  <defs>
    <radialGradient id="lapglow" cx="0.5" cy="0.25" r="0.6">
      <stop offset="0" stop-color="#bfe6ff" stop-opacity="0.95"/><stop offset="1" stop-color="#7cc4ff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <path class="glow" d="M12 5.2L18 17.5H6Z" fill="url(#lapglow)"/>
  <path d="M2.6 6.5V10.5A9.4 9.4 0 0 0 21.4 10.5V6.5" stroke="#c9d3dc" stroke-width="2.6" stroke-linecap="round" fill="none"/>
  <path d="M2.6 6.5V10.5A9.4 9.4 0 0 0 21.4 10.5V6.5" stroke="#8796a6" stroke-width="0.8" stroke-linecap="round" fill="none"
    transform="translate(0 1.6)" opacity="0.7"/>
  <circle class="lamp" cx="12" cy="4.4" r="1.6" fill="#e8f6ff"/>
</svg>`;

const THEMES = {
  Meadow: { key: 'meadow', art: MEADOW },
  Autumn: { key: 'autumn', art: AUTUMN },
  'The Pipe': { key: 'pipe', art: PIPE },
};

// { key, art } for a lap name; an unknown name gets the meadow look.
export function lapTheme(name) {
  return THEMES[name] || THEMES.Meadow;
}

export const LAP_DEMO = Object.keys(THEMES);
