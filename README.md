# ollie

A tiny skateboarding game on a tiny planet, made with three.js.

You skate along a road that wraps round a small round world. The road is
three times longer than the planet is round, so each time you come back round
you are somewhere new: first a green meadow, then an autumn wood, then a long
concrete pipe you can ride up the walls of. At the end of the pipe a big ramp
throws you into a backflip, you land back at the start, and it loops forever.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5180/.

## Controls

| Key | What it does |
| --- | --- |
| W or Up | push (go faster) |
| S or Down | brake |
| A / D or Left / Right | carve left and right (in the pipe: climb the walls) |
| hold Space, then let go | crouch, then ollie (jump) |
| in the air: W / S / A / D | kickflip / heelflip / shove-it / tre flip |
| in the air: Q / E | spin left / right: a tap is a 180, each extra tap or holding it adds more |
| in the air: F | backflip |
| R | start a new run from the beginning |
| T | start a new run just before the pipe |
| H | hide or show the help |
| C | switch between the far planet view and the close view |
| scroll wheel | zoom between the far and close views |
| drag the mouse | look around (double-click to reset) |

If you are too slow to get up a ramp and stop on it, you roll back down it.
Pushing (W, or the automatic push when you are slow) always gets you up and
over, even from a standstill at the foot of the ramp.

Trick keys work in any air: after an ollie, off a ramp, or popping off a rail.
On the ground W, S, A and D only push, brake and turn. Tapping W to push while
you roll over a ramp keeps pushing: a W that comes in a run of push taps never
starts a kickflip, so you only flip when you mean to. A trick key pressed while
you crouch (Space held) waits and starts the moment you leave the ground.

The first trick of each jump is the easy one:

- A flip that is at least half done when you touch down finishes on its own and
  counts. In a short air a flip also plays a little faster so it fits. Pressed
  so late that it could not get halfway, the key is just ignored (the screen
  says, for example, "kickflip: too late"), so a late first trick never makes
  you fall.
- A tap of Q or E turns you a clean 180 and stops there. Tap twice (or hold)
  for a 360. After a 180 you land riding backwards, and a moment later the
  skater pivots back round to face forward (the 180 still counts). If there isn't enough air left, you settle on the nearest half
  turn instead. Holding Q or E all the way to the ground and landing sideways
  still makes you fall.
- F (backflip) fits itself to the air too, as long as you press it early. Even
  a quick tap ollie on flat ground has room for one.

Every trick after the first in the same jump is a gamble: it must really finish
before you land, or you bail, and it pays half its points. A higher ollie gives
you room. For example, a full crouch ollie on flat ground has room for a
kickflip and then a heelflip; a quick tap ollie does not, and the heelflip
bails. A second flip key pressed while the first is turning waits for it, and
pressing the same key again is ignored. Rolling off a ramp without an ollie,
you get one flip.

While you are in the air, each trick shows above the skater with a ring that
fills up. It turns green with a tick once landing would be clean. If you do
fall, the "Bail!" note says why, for example "heelflip not finished".

Land on a rail to grind it. Any air of about half a second or more scores a
little on its own, so rolling off a kicker counts. The big jump at the end of
the pipe, with its automatic backflip, pays the most: +847 with no keys.

Leave the keys alone and the skater pushes along by themselves, round and
round, so the game plays itself.

A new run (R or T) sets the score back to 0, and from then on your best score
so far shows under it as "best", until you reload the page. For example, score
1,694, press R, and the score reads 0 with "best 1,694" under it.

## How it works

The skater never really moves. They stay at the top of the planet and the
planet turns under them, like a treadmill.

The road is one closed loop, three planet-widths long. The planet's surface is
cut into 24 wedges, and each wedge has three versions, one for each lap. A
wedge only swaps to its next version while it is round the far side of the
planet, where the camera cannot see it. So the scenery in front of you is
always the stretch of road you are about to ride, even though you are going
round the same ball.

The pipe is part of the same road. Inside it, steering and the bends push you
up the curved wall, and the camera turns with you.

Everything is drawn from simple shapes in code. There are no image or model
files.

## Files

- `src/track.js`: the road's shape, the ramps and rails, and where the pipe is
- `src/planet.js`: the ground, trees and props, and the wedge swapping
- `src/game.js`: the skating physics, tricks, grinds and falls
- `src/skater.js`: picks which character model rides in the game (now "Chunky" in a knit
  earflap hat with braided cords that swing, a baggy navy crewneck, wide raw-denim jeans and
  black trainers with gum soles, built in `src/looks/models/yours.js`). See it up close, and
  try the other hats, at http://localhost:5180/chunky.html
- `src/hud.js` and `src/lapbadge.js`: the score, trick pop-ups and the lap name beside the
  logo, with a small drawing for each lap (add `?lapdemo` to the URL to cycle through them)
- `src/looks/`: the skater rig and the character models (`models/model1.js` to `model8.js`)
- `src/ambient.js`: the clock for moving scenery: swaying plants, water, birds, pigeons, leaves
- `skaters.html`: a page that shows all eight character models riding side by side, at
  http://localhost:5180/skaters.html. `skaters-builds.html` and `skaters-outfits.html` show
  earlier rounds (body shapes and outfits)
- `src/cameraRig.js`: the far view, the close view and the blend between them
- `src/main.js`: puts it all together, plus lights, fog and keyboard input
