// The skater in the game: the "Chunky" character model picked from skaters.html, in the clothes
// the user chose (src/looks/models/yours.js): a black line-knit earflap hat with braided cords, a baggy washed navy
// crewneck, wide raw-denim jeans and black leather and suede trainers with gum soles. The body,
// board and pose maths live in src/looks/; main.js only calls `new Skater()` and game.js drives it through the same groups and pose numbers as before.
import { LookSkater, DECK_Y } from './looks/rig.js';
import { YOURS } from './looks/models/index.js';

export { DECK_Y };

export class Skater extends LookSkater {
  constructor() {
    super(YOURS);
  }
}
