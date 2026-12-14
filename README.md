# Dawncatch

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/An401500/dawncatch-makefun/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/An401500/dawncatch-makefun/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A small lake, one good morning. A complete fishing game in plain static
files — no build step, no network requests, no image or audio assets:
every fish is drawn procedurally on canvas and every sound is synthesized
with WebAudio.

## Play

Serve the folder and open the game:

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` from any static HTTP server.

You have 180 seconds of daylight on a dock at first light.

- **Hold SPACE** (or the mouse) to charge a cast, release to throw.
  Farther water holds bigger shadows.
- **W/S** sets the lure depth while you wait, **A/D** nudges it.
  Each of the eight species keeps its own depth band, so where the lure
  hangs decides what can bite — glass minnows near the surface, velvet
  catfish in the mud, and one golden dawnfish somewhere in between.
- Strike with **SPACE** the moment the bobber dives and the "!" shows.
  Too early scares them off; too late and the lure comes back empty.
- **Hold to reel, release to ease off.** Tension climbs while you reel
  and while the fish surges; let it run into the red and the line snaps.
  When the fish thrashes up or dives, counter with **W/S**.
- Landed fish sell for coins by weight. Press **L** for the catch log
  and tackle shop: a willow rod (slower tension), a long line (farther
  casts), an amber lure (faster, rarer bites) and a hot thermos
  (+30 seconds). The clock waits while you shop.
- At dusk the ledger grades the day: earnings plus species variety.

**P** pauses, **M** mutes, **R** starts a new morning.

## Screenshots

`screenshots/` holds real renders of the game taken in Chrome from the
deterministic scenes in `shots.json` (`?shot=reel|dawn|catch|ledger&seed=1`):
the reel fight with a lantern pike airborne, the title at first light,
a golden dawnfish catch card, and the catch log with the tackle shop.

## Layout

- `game/` — the static game (`index.html`, `style.css`, ES modules in
  `game/src/`: game logic and rendering, procedural fish, species table,
  synthesized sound, seeded RNG).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with
  the vendored make.fun library, pre-checking the screenshot caps.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
