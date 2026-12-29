# Serpentrail

[![CI](https://github.com/port1991/serpentrail/actions/workflows/ci.yml/badge.svg)](https://github.com/port1991/serpentrail/actions/workflows/ci.yml)

A Snake game that runs in the browser. The whole game (rules, movement, collision, drawing) is written in the Blood programming language and compiled to WebAssembly; a small JavaScript host only runs the 60 Hz loop, passes keyboard and touch input in, and copies the pixel framebuffer onto a `<canvas>`.

Serpentrail is an independent project by zatoshi.dev, built with the Blood programming language. It is not affiliated with or endorsed by the Blood project.

**Play it online: https://port1991.github.io/serpentrail/**

![Serpentrail gameplay](media/screenshot.png)

![Serpentrail demo: title, play, pause, game over, restart](media/demo.gif)

## Features

- Classic Snake on a 20 x 14 board: eat the red drops, grow, avoid the walls and your own tail.
- Smooth motion: the snake slides between cells instead of jumping, and the tail shrinks as it leaves its cell.
- Controls: arrow keys or WASD, swipe on the game screen, and on-screen buttons on phones and tablets (including Start and Pause).
- Two turns can be buffered between steps, so quick double turns (for example up then left) are not lost. Reversing into yourself is ignored.
- Score (+10 per drop) and best score, saved in the browser with `localStorage`.
- Speed-up: one step every 9 frames (about 6.7 steps per second) at the start, one frame faster every 50 points, down to 4 frames (15 steps per second).
- Pause and resume with P or K, game over screen with the final score and a "new best" marker, restart with Space or Enter.
- Filling the whole board wins the game.
- Short sound effects for eating, turning, starting and dying, with a mute button.

## Play locally

The repository already contains the built `docs/serpentrail.wasm`. Serve the `docs/` folder (opening `index.html` directly from disk cannot load the `.wasm` file):

```sh
git clone https://github.com/port1991/serpentrail
cd serpentrail
cd docs && python3 -m http.server 8000
```

Open http://127.0.0.1:8000/index.html.

## Build from source

Install Blood 0.0.26:

```sh
curl -fsSL https://blood-lang.org/install.sh | sh
```

Then:

```sh
./build.sh        # builds docs/serpentrail.wasm
blood check
blood lint
blood test
```

## Controls

| Action | Keys | Touch |
|---|---|---|
| Move | Arrow keys or W A S D | Swipe on the screen, or the arrow buttons |
| Start / restart | Space or Enter | Tap the screen, or START |
| Pause / resume | P or K | II button |

## Tests

The game logic is plain Blood over a byte buffer, so it is tested without a browser. `blood test` runs 26 tests: 18 for Serpentrail and 8 from the vendored kit.

```
$ blood test
ok listed=0 picked=26 executed=26 passed=26 failed=0 skipped=0 refused=0
$ blood check
ok: check
$ blood lint
ok: 0 lint findings
```

The Serpentrail tests cover the title screen, starting and moving, turning and refusing reversals, buffered double turns, eating and growing, food never spawning on the snake, wall and self collisions, the speed-up, pause and resume, the saved high score, restart after game over, the previous positions used for sliding, and drawing.

## End-to-end run

The built page was served locally and played in Google Chrome on a virtual display, driven through the Chrome DevTools protocol with real key, mouse and touch events. A small script steered the snake toward food. Output from that run:

```
title    scene 0, score 0, best 0
Space    scene 1 (playing)
t 1.2    score 10, length 5
pause    P -> scene 2 (paused), snake frozen
t 6.4    score 20, length 6
t 8.5    score 40, length 8
t 9.9    score 50, length 9, speed 8 frames per step
t 18.5   score 90, length 13
game over  scene 3, score 90, best 90, localStorage serpentrail.highscore = 90
restart  Space -> scene 1, score 0, best 90
reload   title screen, best 90 restored from localStorage
```

Swipe and touch checks on the same page, with Chrome emulating a 390 x 844 phone:

```
swipe up on canvas     scene 1 (a direction starts the game)
swipe down             dir 1 (down)
swipe right            dir 0 (right)
START button tap       scene 1
UP button tap          dir 3 (up)
LEFT button tap        dir 2 (left)
II button tap          scene 2 (paused)
II button tap again    scene 1 (resumed)
DOWN button tap        dir 1 (down)
touch swipe right      dir 0 (right)
```

No JavaScript errors were reported during the runs.

## How it is built

- `main.blood`: the game. State lives in a host-owned byte buffer of 32-bit slots (direction, body cells, food, score, best score, scene). `game_tick` advances one 60 Hz step and returns sound event bits; `game_draw` paints a 160 x 120 RGBA framebuffer.
- `serpentrail_tests.blood`: unit tests.
- `vendor/blood_game_kit/`: [blood-game-kit](https://github.com/port1991/blood-game-kit) v0.1.0, vendored unchanged (MIT, same author). It provides the framebuffer drawing, pixel font, input bits, scenes and timers, random numbers and sound events.
- `docs/blood-game-host.js`: the browser host from blood-game-kit, unchanged.
- `docs/index.html`: the page, with the high score in `localStorage`, swipe handling and touch buttons.
- `docs/serpentrail.wasm`: the compiled game.

## Related projects

- [blood-game-kit](https://github.com/port1991/blood-game-kit) is the kit this game is built on. Its examples are Space Invaders and Pong.

## Limits

- Browser only; there is no native window.
- The best score is kept per browser in `localStorage`, not online.
- The board is a fixed 20 x 14 grid with solid walls (no wrap-around).
- Blood is pre-alpha; this project targets Blood 0.0.26.

## License

MIT. Copyright (c) 2026 MadScientist / zatoshi.dev. The vendored blood-game-kit is also MIT, copyright 2026 MadScientist (Zatoshi.dev).
