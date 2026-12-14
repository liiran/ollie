// The character models on skaters.html: your outfit first (Chunky in the clothes you picked),
// then the eight models, which all use build 1's sizes (default dims) and the first outfit; each
// file builds its own meshes in its own art style.
import m1 from './model1.js';
import m2 from './model2.js';
import m3 from './model3.js';
import m4 from './model4.js';
import m5 from './model5.js';
import m6 from './model6.js';
import m7 from './model7.js';
import m8 from './model8.js';
import yours from './yours.js';

// Chunky (7) in the clothes the user picked: the game's skater, card 1 on skaters.html
export const YOURS = yours;
export const CHUNKY = m7;
export const MODELS = [yours, m1, m2, m3, m4, m5, m6, m7, m8];
