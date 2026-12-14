# ollie

A tiny skateboarding game on a tiny planet, made with three.js.

The road wraps round a small world three times, so each lap looks different: a
meadow, then an autumn wood, then a concrete pipe that ends in a big ramp and a
backflip back to the start.

![One loop: tricks and a rail grind in the meadow, the autumn wood, the pipe and the big jump](docs/ride.webp)

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5180/.

## Controls

| Key | |
| --- | --- |
| W / S | push / brake |
| A / D | turn (in the pipe: ride up the walls) |
| Space | hold to crouch, let go to ollie |
| W S A D in the air | kickflip, heelflip, shove-it, tre flip |
| Q / E in the air | spin (a tap is a 180) |
| F in the air | backflip |
| R / T | restart / skip to the pipe |
| C, scroll, drag | camera |
| H | hide the help |

The first trick of a jump is safe. Extra tricks must finish before you
touch down, or you bail. Leave the keys alone and the game plays itself.

## How it works

The skater stays still on top of the planet and the planet turns under them,
like a treadmill. Scenery round the far side, out of view, swaps to the next
lap's version, so the same ball shows a meadow on one lap and an autumn wood on
the next.

Everything is drawn from shapes in code, with no image or model files.
