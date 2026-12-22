# Backlog

Features to build and things to fix. Move an item to "Done" (with the date) when it has been merged to `main`.

## Features

- [ ] **Level 3: The Bio-Mechanical Nebula** (the third world; worlds cycle with `level % 5` now that world 4, the Asteroid Storm, and world 5, Cosmic Christmas, exist). Same C64 style, about 40 s plus slowdown, boss and black hole. Harder through patterns to learn, not more speed; every danger is telegraphed.
  - *Look and sound:* dark purple nebula with dithered purple and green "veins" that pulse slowly; a low heartbeat that speeds up through the level; original organic sounds.
  - *Flow:* entry with drifting spore pods (0–8 s) → drone formations and leeches (8–18 s) → event "The Eye" (~18 s) → tentacle vines and membrane walls (18–28 s), event "Nebula Pulse" (~25 s) → a hive and a nebula current (28–37 s) → slowdown with only spores and a few drones, louder heartbeat, the boss rises.
  - *Enemies:* **Spore Pod** (1 hit, bursts into 4 slow spores), **Bio-Drone** (2 hits, small beetle craft that always flies in formation), **Leech** (1 hit, latches on and slows sideways movement until shaken off by steering left-right, or removed by the twin or a smart bomb; does not kill), **Jelly Sentinel** (3 hits, invulnerable while glowing, leaves a stinging trail), **Mimic** (2 hits, looks like a yellow sun but does not float in a wave, turns into a biting creature up close; at most twice per level).
  - *Hazards:* **membrane walls** with one gap (cells can be shot open), **tentacle vines** that wiggle as a warning and then lash in from a side, **acid drops** (slow, in bursts, cannot be shot), **nebula current** that pushes the ship sideways for a few seconds (shown by streaks).
  - *Formations:* V of 5 drones, a snake of 6 in a sine wave, a pincer from both sides, a ring of drones circling and protecting a hive.
  - *Events:* **The Eye** (a giant eye opens in the background and follows the ship for 3 s, foreshadowing the boss), **Nebula Pulse** (darkness for 5 s; only a circle around the ship and the enemies' glowing eyes are visible), the **Mimic** sun, the **Hive** (spawns a swarm until it is shot).
  - *Boss, The Void Queen:* the largest sprite (about 48×40): purple and green carapace, a crown of spikes, a glowing red and yellow central eye that follows the ship and pulses with the heartbeat, four segmented tentacles. 60 hits in total, a flash and a sound at each phase:
    1. *Awakening* (100–66 %): two tentacles sweep diagonally after a shadow warning; the eye fires a fan of 3 spores. Shoot the eye.
    2. *Defence* (66–33 %): the eye closes and is invulnerable while drones spawn in formation. Shoot off two tentacle tips (5 hits each) to open it again. A smart bomb does nothing to the closed eye.
    3. *Rage* (below 33 %): faster; the eye fires a laser beam that sweeps across the screen after an aim line, while acid rain falls. Shoot the eye between sweeps.
    - *Defeat:* the eye bursts, the veins go dark one by one and the Queen is pulled into the black hole before the ship.
  - *Build in three steps, each reviewed with `game-reviewer` before merging:*
    - [x] World, background and enemies with formations
    - [ ] Hazards and events
    - [ ] The Void Queen
- [ ] **Back end and a simple database for a shared high score list:** today the top 10 is saved per browser in localStorage (`HighscoreService`). Add a small back end with a simple database so that scores from several players end up on one shared list. Decisions to make: hosting (the game is a static GitHub Pages site today), API shape (post a score, fetch the top list), the database (for example SQLite), how to stop cheated scores (validate score against level and time, rate limiting), whether players need accounts or just a 3-letter name, and how the game works offline (keep the local list as a fallback and sync when online). The JS interop and `HighscoreService` should change together, and `OnGameOver(score, level)` already carries what the server needs.
- [ ] **More differences between levels:** after the three worlds, later levels only repeat them. Ideas: higher start and top speed per round, denser obstacles, longer levels.
- [ ] **Keep the screen awake while playing:** use the Screen Wake Lock API so the phone screen does not turn off during a level.
- [ ] **Continue on the level where you crashed:** after GAME OVER the game restarts on level 1 (or the `?level=N` start level), so a player who crashed on level 2 meets the level 1 boss next, which is confusing. Offer to continue on the level reached, for example "PRESS TO RETRY LEVEL 2", with the score reset or a penalty, and keep the high score fair.
- [ ] **Level select in the settings:** start on any level already reached, instead of the `?level=N` test parameter.
- [ ] **Pause:** pause the game (for example with P or Escape, and when the page is hidden).

## To fix

- [ ] **HUD meters can overlap the smart bomb icons:** when several power-ups are active at the same time, their meters run into the bomb icons in the top right.
- [ ] **GitHub Actions on Node.js 20:** `actions/checkout@v4`, `actions/setup-dotnet@v4`, `actions/setup-node@v4` and `upload-pages-artifact@v3` run on Node.js 20, which GitHub is phasing out. Move to versions that run on Node.js 24 when they are available.
- [ ] **Not verified on a real phone:** the touch buttons, vibration and sound volume have only been tested in the browser's mobile view.

## Known limitations

- Vibration only works on Android; iPhone browsers do not support it.
- Settings are saved per browser and device, not shared between devices.
- The shared high score list cannot be fully protected against cheating: the game runs in the browser, so a crafted request with a plausible score is accepted. The API only rejects implausible scores and limits how often an IP can post.

## Done

- 2026-12-22: World 5, Cosmic Christmas (level 5, 10, …): ice meteorites, splitting snowflakes, baubles, aliens in Santa hats, reindeer teams, gift-wrapped power-ups, a "BLIZZARD!" second half with gusts, "Jingle Bells" and the end boss Santa Claus with four attacks and three phases. Worlds now cycle every five levels.
- 2026-12-22: Fixed: the end bosses stood still instead of patrolling from side to side (since world 4 was added), and normal and big shots had no sound (since the faster fire in world 3).
- 2026-11-30: Only the top 3 scores on the shared or local list get to enter a name (the list still keeps 10); the name field is left-aligned.
- 2026-11-30: High score names can be up to 8 characters (was 3), in the entry field, the shared list API and the list layout.
- 2026-11-30: Smart bombs are refilled to 3 at the start of each new level (never more than 3); before, you only had 3 per game.
- 2026-11-30: World 4, the Asteroid Storm (level 4, 8, …): burning asteroids with a "METEOR STORM" second half, three world 4 weapons (Double Cannon, Spread Shot, Heavy Laser) and the end boss Magma Titan with three attacks and three phases. Worlds now cycle every four levels.
- 2026-11-29: New end boss for odd levels: a larger insect-like warship in C64 style with cannon pods, blinking lights and a pulsing core, announced by its own brass fanfare.
- 2026-11-29: Speed cap lowered to 110 so that it is actually reached before the level ends (the old cap of 150 was never reached).
- 2026-11-29: Unit tests for the C# code and the game logic, run in GitHub Actions before publishing.
