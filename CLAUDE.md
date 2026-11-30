# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

C64-style space shooter: Blazor WebAssembly PWA (.NET 11) wrapping a plain-JavaScript game. `README.md` documents gameplay, the file-by-file architecture and the JS interop contract; `BACKLOG.md` lists planned work and known issues (move items to "Done" with the date when merged to `main`).

Version control is Git (not SVN); `main` is the default branch.

## Commands

```powershell
dotnet watch                                   # run locally; add ?level=N to the URL to start on level N
dotnet test tests/SpaceViber.Tests             # xUnit + bUnit (services, Razor components)
dotnet test tests/SpaceViber.Tests --filter "FullyQualifiedName~HighscoreServiceTests"   # single class/test
node --test tests/js/game.test.mjs             # game logic (Node 22+, no npm packages)
cd api; npm test                               # high score Worker API (Vitest in the Workers runtime, local D1)
node --test --test-name-pattern "boss" tests/js/game.test.mjs                            # single JS test
```

Before merging changes to the game (`game.js`, `tests/js`, CSS/HTML or the interop), run the `game-reviewer` subagent (`.claude/agents/game-reviewer.md`); it runs the tests and reports ranked findings without editing code.

CI (`.github/workflows/pages.yml`) on every push to `main` first tests, migrates (D1) and deploys the API in `api/`, then runs both app test suites and publishes to GitHub Pages; a failing test blocks the deploy. There is no linter.

## Architecture notes

- **Split of responsibilities:** everything real-time (canvas rendering, sprites, Web Audio, input, game loop, levels, bosses) lives in the single file `wwwroot/game.js`. Blazor only owns the page state (start / playing / game over), the high score list, settings and localStorage persistence. Don't move game logic into C#.
- **Interop contract** (change both sides together): `game.js` exposes globals `window.startGame(dotnet, best)` and `window.applySettings(settings)`; it calls back `OnPlay`, `OnGameOver(score, level, durationMs)` and `OnOpenSettings` on `Pages/Home.razor` via `invokeMethodAsync`. Settings keys (`volume`, `vibration`, `buttons`) must match between `SettingsService` and `game.js`.
- **Game resolution** is a fixed 160×200 logical canvas (`W`, `H`), scaled by CSS. Sprites are generated procedurally in code (`makeSprites`), not loaded from image files. Tuning constants (`MAX_SPEED`, `LEVEL_LEN`, `END_SPEED`, `BOSS_HP`, …) sit near the top of the game section.
- **Odd vs. even levels** are two different worlds (obstacles, background, boss); `spawn(ending, lv2)` picks obstacles per world.
- **JS test harness** (`tests/js/harness.mjs`) runs `game.js` in a Node `vm` with stubbed canvas/Web Audio/DOM, seeded RNG and simulated 60 fps time. `startGame` returns a handle (`state`, `mode`, `best`) that tests read and mutate via `g.s`. When adding new browser APIs to `game.js`, stub them in the harness or the tests break. Tests typically use the `calm()` helper to disable random spawns and place objects manually.
- **C# tests** live inside the app folder; `space-viber.csproj` excludes `tests/**` from the app build. bUnit's fake JS runtime stands in for localStorage and the game.
- **Service worker** caches only in published Release builds (`service-worker.published.js`); in development it does nothing, so offline/caching bugs only reproduce after `dotnet publish -c Release`. CI rewrites `<base href>` in `wwwroot/index.html` before publish — keep the exact `<base href="/" />` string.
- **Shared high score API** lives in `api/` (Cloudflare Worker + D1, TypeScript, its own npm project). `HighscoreService` talks to it via `ApiUrl` in `wwwroot/appsettings.json` and falls back to localStorage. The plausibility limits in `api/src/index.ts` are derived from `MAX_SPEED` and the bonus values in `game.js`; update them together. Schema changes go in a new file in `api/migrations/`.

## Conventions

- Code comments, commit messages and test names are in Swedish; `README.md` and `BACKLOG.md` are in English.
- When gameplay changes (power-ups, scoring, levels, controls), update the corresponding tables in `README.md`.
