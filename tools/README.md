# Checks and tools

Two sets of checks. Both test what the game does, not how the code is laid out.

## Running them

```
npm install
npm test            # fast checks in Node, no browser, about 1 second
npm run dev         # in another terminal: start the game
npm run check       # browser checks against http://localhost:5180, about 40 seconds
```

To check another running copy, give its address:

```
npm run check -- http://localhost:5181
$env:BASE = 'http://localhost:5181'; npm run check      # PowerShell
BASE=http://localhost:5181 npm run check                 # bash
```

To run one browser file: `npm run check -- tests/browser/jump.test.mjs`.

`npm test` loads the game code straight from `src/`. To test another copy's code, point
`OLLIE_SRC` at its `src` folder: `OLLIE_SRC=C:/path/to/ollie/src npm test`.

The browser checks start headless Chrome (one per test file, one file at a time). Chrome is
looked for at `C:/Program Files/Google/Chrome/Application/chrome.exe`; set `CHROME` to use
another path.

## Reading the results

- `✔` passed, `✖` failed. The `ℹ` lines under a check are the numbers it measured, for example
  `loopSeconds 48.1, bails 0, airs 11`.
- A check marked `# TODO` is a known bug with its ID from the triage list or the test findings
  (none are left now). It still runs and prints why it fails, but it does not fail the run. Once the
  fix lands it shows `✔ ... # TODO`: then take the `todo` option off that check so it guards
  against the bug coming back.
- If you save a file while `npm run check` runs against the dev server, the page hot-reloads and
  a check can fail with "Execution context was destroyed". Run it again.

## What is checked

`npm test` (tests/unit):

| Check | What it means for the player |
| --- | --- |
| distance and angle convert back and forth | position along the road and position round the planet always agree |
| s really is metres | a 0.5 m step along the road is 0.5 m on the planet, everywhere |
| wrapping round the loop | s and s + L are the same place; no jump or kink where the loop closes |
| laps start where lapOf says | the lap name changes exactly when the planet has turned once more |
| a loop holding W | you get all the way round, lap 1, 2, 3 and back to 1, with no fall and never below 2 m/s |
| an ollie on flat ground | letting go of Space leaves the ground and you land on your feet |
| a flip trick started at take-off | W, S, A, D tricks land clean on flat ground and score |
| a trick right after an ollie | W, S, A, D (and F) tapped 0.05 to 0.2 s after take-off, from a tap ollie or a full crouch, land clean and pay more than the plain ollie |
| a trick with 0.3 s of air left | a kickflip or tre pressed 0.3 s before touchdown still lands and scores |
| a trick pressed just before landing | 0.12 s before touchdown the key is ignored: no fall, nothing extra paid |
| a 180 then facing forward | an ollie with a Q tap lands a 180 backwards and pays, and within 1 s you ride facing forward again |
| [T1] stuck on a ramp | if you coast to a stop on a ramp, holding W gets you moving again |
| [A3] tap-to-push | tapping W to push through lap 1 (no Space) never starts a kickflip off a ramp and never makes you fall |
| [F2b] first trick | one trick key per jump, pressed at any moment (every 0.03 s, tap and full ollie, W S A D F), never makes you fall |
| [F2b] second trick on a tap ollie | a kickflip then a backflip, or a heelflip or tre pressed after the kickflip is done just before touchdown, ends in a fall: an extra trick must really finish |
| [F2b] a flip key while a flip turns | on a tap ollie it waits, and is dropped if there is no air left: the first flip lands and pays |
| [F2b] two flips on a full ollie | a kickflip then a heelflip on a full crouch lands and pays more than the kickflip alone |
| [F1] idle play | let go anywhere (every metre, after braking to a stop, rolling back, a lost Space key-up, on a rail at a crawl) and the game rides itself 3 loops, never under 2 m in 10 s, with no help from its idle guard (`game.rescues` stays 0) |

`npm run check` (tests/browser):

| Check | What it means for the player |
| --- | --- |
| default view, one loop | wedges within 0.28 of a turn ahead show the lap you are about to ride (and just behind, the one you rode); no wedge ever swaps where you can see it |
| at every drag limit | the same near-zone rule holds with the camera dragged as far as the mouse can take it |
| [C2] no swap seen at the drag limits | at every drag limit a loop's swaps change at most 4 stray pixels on a wedge edge, nothing a player could notice (the default view must change none) |
| the big jump | holding W or not: close view in the pipe, more than 4 m of air, a clean landing that scores, back on lap 1, far view again, HUD says the lap 1 name |
| restarting mid-trick | after a restart you stand on the ground; the old trick neither scores nor makes you fall |
| [C1] restart gives score 0 | gotoS, goto, R and T all start a fresh run with score 0, and the HUD shows 0 |
| real keys | W speeds you up (2.5 s on the game's own clock, more than 1 m/s faster), Space jumps, C switches the view, T puts you before the pipe |
| no errors | no page errors, console errors or failed requests on load, while running, or over a loop |

How "no swap is ever seen" is decided: each time a wedge swaps, the frame is drawn twice, once
with the old version and once with the new one, and the two pictures are compared pixel by pixel.
If any pixel changes by more than 3 colour levels, the swap was visible. This does not rely on
the game's own `forcedVisible` counter, which uses a handful of probe points per wedge and can
miss a swap at the edge of the screen. The drag limits are found by dragging the real mouse
across the canvas, so the check follows any change to the limits.

## Tools

Each one takes an optional base URL (any argument starting with `http`), else `$BASE`, else
http://localhost:5180.

| Tool | What it does |
| --- | --- |
| `node tools/shoot.mjs <outDir> [names\|all]` | screenshots of named moments: orbit, push, ollie, chase, approach, mouth, tube1, tube2, tube3, exit, launch, flight, pullback. `outDir` must be outside the repo. `W` and `H` set the size |
| `node tools/swapcheck.mjs` | one loop in the default view and at each drag limit; prints swaps seen, where on screen, and the game's own counters |
| `node tools/ride.mjs` | a loop holding W, a flat ollie and kickflip, a late kickflip, and real key presses |
| `node tools/landing.mjs` | the pipe exit, big jump and landing, holding W and with no keys |
| `node tools/perf.mjs` | wedge visibility and render timings in the far view and in the pipe |
| `node tools/record.mjs <outDir>` | rides one loop with tricks and records it frame by frame as a seamless loop; with `FFMPEG` (and `GIFSICLE`) set, also an mp4, a GIF and the README's WebP. `outDir` must be outside the repo |

`tools/scenarios.mjs` holds the rides themselves, shared by the tools and the checks.
`tools/lib.mjs` starts Chrome, opens the game and collects errors.
