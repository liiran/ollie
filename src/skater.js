// The skater in the game: the "Chunky" character model (boxy hoodie with a printed logo,
// wide pants piled over puffy shoes, a slouch beanie), picked from the eight models on
// skaters.html. The body, board and pose maths live in src/looks/; main.js only calls
// `new Skater()` and game.js drives it through the same groups and pose numbers as before.
import { LookSkater, DECK_Y } from './looks/rig.js';
import { MODELS } from './looks/models/index.js';

export { DECK_Y };

const CHUNKY = MODELS[6]; // card 7 on skaters.html

export class Skater extends LookSkater {
  constructor() {
    super(CHUNKY);
  }
}
