# Backlog

Features to build and things to fix. Move an item to "Done" (with the date) when it has been merged to `main`.

## Features

- [ ] **More differences between levels:** level 3 and later only repeat the two worlds. Ideas: higher start and top speed per level, denser obstacles, longer levels, a new world or boss for level 3.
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
- The high score list and settings are saved per browser and device, not shared between devices.

## Done

- 2026-11-29: New end boss for odd levels: a larger insect-like warship in C64 style with cannon pods, blinking lights and a pulsing core, announced by its own brass fanfare.
- 2026-11-29: Speed cap lowered to 110 so that it is actually reached before the level ends (the old cap of 150 was never reached).
- 2026-11-29: Unit tests for the C# code and the game logic, run in GitHub Actions before publishing.
