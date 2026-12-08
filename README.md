# tidewater-cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/elsm4n/tidewater-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/elsm4n/tidewater-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Tidewater Cup** is an original six-a-side street soccer game for the desktop browser. You play the
Harbor Kites (blue, attacking right) against the Ember Foxes over two halves on a walled pitch where the
boards are in play, so the ball never stops for a throw-in. Level at full time? Golden goal decides it.

![Match in play](screenshots/2-play.png)

- A full match: kick-off, two halves on a running clock, half time, golden-goal extra time, a full-time
  screen with shots, passes, saves and possession, and a rematch.
- Twelve players with their own AI: pressing and covering defenders, a striker who makes runs, keepers
  who come off their line, dive and parry.
- Charged shots with lift, passes aimed with the stick, tackles, sprinting on a stamina bar, and
  automatic or manual player switching.
- Three opponents: Casual, Pro and Legend.
- Every sound (kicks, whistle, crowd, the goal roar) is synthesised with Web Audio; all art is drawn on
  a canvas. No assets, no libraries, no network requests: it runs from its own files, offline.

| Title | Goal | Full time |
| --- | --- | --- |
| ![Title](screenshots/1-title.png) | ![Goal](screenshots/3-goal.png) | ![Full time](screenshots/4-fulltime.png) |

## Controls

| Key | Action |
| --- | --- |
| `WASD` / arrows | run |
| `Space` / left click | shoot (hold for power; a click aims at the cursor) |
| `E` / right click | pass with the ball, switch player without it |
| `Shift` | sprint |
| `Q` | switch player |
| `P` · `M` · `Esc` | pause · mute · back to the title |

## Run it

```sh
node serve.ts   # then open http://localhost:8080
# or just open game/index.html in a desktop browser
```

`?seed=N` fixes a match; `?shot=start|play|goal|end&seed=N` stages the scenes in `screenshots/` (see `shots.json`).

## Layout

- `game/index.html`, `game/src/` — the game: `config.js` (tuning, teams), `sim.js` (physics, rules, AI),
  `render.js` (canvas drawing), `audio.js` (synthesised sound), `main.js` (input and the loop).
- `main.ts`, `vendor/makefun-game.ts` — the make.fun entry program and its vendored library.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
