# Hyper-Viber

A C64-inspired space game built with Blazor WebAssembly as a PWA.

**Play:** https://marcus-johanssonx.github.io/hyper-viber/

The game can be installed as an app from the browser menu ("Install app" or "Add to Home screen") and then works offline.

## How to play

- **Steer:** arrow keys left/right, and up/down to move forward and back. The ship can never leave the screen. On touch screens, use the direction pad below the game.
- **Touch buttons:** shown on touch screens. They hide as soon as you use the keyboard, and come back when you touch the screen.
- **Shoot:** press space. On touch screens, hold the FIRE button for automatic fire. In world 3 the ship fires almost twice as fast.
- **Smart bomb:** press Enter, or tap the BOMB button (or the bomb icons in the top right). It destroys everything on the screen except your ship (the end boss only takes damage). You have 3, and each new level fills them up to 3 again (never more); the icons in the top right show how many are left.
- Dodge the obstacles, which depend on the level (see Levels). The game speeds up the further you fly, up to a top speed.

### Settings

Open the settings with the gear button on the start screen, or press S. Changes are saved in the browser right away.

| Setting | Options |
|---------|---------|
| Sound | Volume 0–100 % (0 = off) |
| Vibration | On or off (vibration only works on Android) |
| Touch buttons | Auto (shown on touch screens, hidden when you use the keyboard), Always or Never |

### Scoring

You earn points for the distance you fly. Shooting things down gives bonus points:

| Target | Bonus |
|--------|-------|
| Small rock, satellite, small planet, flying saucer, alien, enemy UFO | +10 |
| Spore pod, bio-drone, leech (also when shaken off), jelly sentinel, mimic | +10 |
| Burning rock (world 4) | +10 |
| Ice meteorite, large snowflake, bauble, reindeer (world 5) | +10 |
| Spores, stinging trail, small snowflakes | 0 |
| End boss | +100 |
| Magma Titan (world 4 end boss) | +500 |
| Santa Claus (world 5 end boss) | +500 |

The 10 best scores are saved in the browser and shown on the start screen and after GAME OVER. If your score is in the top 3, you enter a name of up to 8 characters.

### Power-ups

Power-ups float down the screen in a wavy path. Fly into one to pick it up. A meter at the top shows how much time is left.

| Power-up | Effect |
|----------|--------|
| Yellow sun | Big shots for 10 s. Big shots can break planets; bigger planets take more hits. |
| Red sun | Spread shots (forward and diagonally to both sides) for 10 s |
| Cyan crystal | Laser for 5 s that destroys everything in its path with one hit |
| Pole star (large, bright, twinkling star with its own chime) | A twin ship flies next to yours for 10 s and fires with you, including big, spread and laser shots. The twin cannot crash. |
| Flying saucer (shoot it down) | Invincible for 10 s: you fly straight through obstacles |

Power-ups stack, so a yellow sun and a red sun together give big spread shots.

In world 4 (Asteroid Storm), weapon capsules come instead of the yellow sun, the red sun and the crystal. A capsule is a blinking box with a letter. Each weapon lasts 10 s, and picking up a new capsule replaces the current weapon. The twin ship fires the same weapon.

| Capsule | Weapon |
|---------|--------|
| Orange **D** | Double Cannon: two parallel shots |
| Red **S** | Spread Shot: five shots fanning out forward |
| Blue **H** | Heavy Laser: a slow, thick bolt that does 4 damage and flies on through the rocks it destroys. Fires more slowly. |

In world 5 (Cosmic Christmas), the yellow sun, the red sun and the crystal come gift-wrapped: a green present with glitter around it. The effects are the same, but you only see what you got when you pick it up. Santa's own presents are red, and dangerous.

### Levels

1. **The level:** fly a set distance (about 40 seconds) while the speed increases.
2. **End of the level:** the ship slows down and only small obstacles appear. Power-ups keep coming.
3. **End boss:** glides in and patrols from side to side. It takes 40 hits (60 for the Magma Titan, 75 for Santa Claus; big shots count double, laser hits and Heavy Laser bolts count four times, a smart bomb counts ten). A red bar shows its health.
4. **Black hole:** when the boss is destroyed, everything stops, a black hole opens and your ship is pulled into it.
5. **Next level:** begins with the ship back at the start position.

There are five worlds, and they repeat: levels 1, 6, 11 … are world 1, Planet Rush; levels 2, 7, 12 … world 2, Alien Void; levels 3, 8, 13 … world 3, the Bio-Mechanical Nebula; levels 4, 9, 14 … world 4, the Asteroid Storm; and levels 5, 10, 15 … world 5, Cosmic Christmas. The world's name is shown under "LEVEL N" when a level starts.

| | World 1: Planet Rush | World 2: Alien Void | World 3: Bio-Mechanical Nebula | World 4: Asteroid Storm | World 5: Cosmic Christmas |
|---|---|---|---|---|---|
| Background | Blue nebula, stars streak past at high speed | Completely black with small twinkling stars | Dark purple nebula with purple and green veins that pulse slowly, and a low heartbeat that speeds up through the level | Dark space with streaking stars and faint glowing brown and red dust | Northern lights, a large pale moon and falling snow, with a string of blinking Christmas lights under the score. "Jingle Bells" plays quietly, speeds up through the level and turns to a minor key when the boss arrives |
| Obstacles | Rocks, planets and satellites | Rocks, aliens, enemy UFOs and burning meteors | Spore pods first, then bio-drone formations, leeches, jelly sentinels and up to two mimics | Burning rocks of different sizes with glowing lava craters and a flame trail. Some come in diagonally and bounce off the edges, some sway in waves. Halfway through, "METEOR STORM": rocks come more often, faster and more often diagonally or in waves | Ice meteorites, swaying snowflakes that split into three small ones, baubles that bounce off the edges, aliens in Santa hats, and sleigh teams of five reindeer led by Rudolph. A quarter of the way in, Santa's sleigh passes in front of the moon (harmless). Halfway through, "BLIZZARD!": more obstacles, and gusts that push the ship sideways; the snow streaks show the wind, and you can always steer against it |
| What can be shot down | Small rocks and satellites; planets need big shots | Everything except meteors: rocks take one hit, green aliens 2, red aliens and enemy UFOs 3 | Everything except the stinging trail (see the enemy table below) | All rocks: small ones take 1 hit, bigger ones 2–3 | Everything: ice meteorites take 1–3 hits, large snowflakes, baubles and reindeer 2, Rudolph 3, aliens 2–3 |
| End of the level | Small rocks, small planets (normal shots break them in two hits) and satellites | Small rocks and aliens | Spore pods and a few drones; the heartbeat gets louder | Small burning rocks | Small ice meteorites and small snowflakes |
| End boss | Large insect-like warship, nose down, announced by a brass fanfare: purple armour plates, curved jaws, swept wings with blinking green lights and a pulsing red core. The cyan cannon pods on its wing tips fire aimed shots at you, and it can be hit anywhere across its wings | Large UFO, announced by an eerie sound, that charges (a blinking red aim line) and then fires a laser beam straight down; move aside when you see the aim line | For now the insect-like warship from world 1 (the Void Queen is planned) | **Magma Titan** (see below) | **Santa Claus** (see below) |

The **Magma Titan** is a giant cracked meteor with lava glowing through the cracks and a pulsing core. It rumbles in while the screen shakes, then patrols from side to side and takes turns with three attacks:

| Attack | What happens | How to dodge |
|---|---|---|
| Lava Burst | A fan of lava blobs sprayed downward | Move between the blobs |
| Meteor Rain | Small burning rocks from the top or the sides; blinking yellow marks show first where they will come in | Move away from the marks or shoot the rocks (1 hit) |
| Core Overload | The core blinks white and a dotted ring grows around the boss while it stands still, then a ring of lava bursts out | The ring has a wide gap diagonally downward on the side away from you; move into it. If you are right next to the boss, the gap is where you are |

It has three phases. At 2/3 health ("PHASE 2") and 1/3 ("CRITICAL!") the pauses between attacks get shorter and the attacks get more blobs and rocks. In the last phase the cracks and core flicker faster and more sparks fly. When it is destroyed it bursts in a large lava explosion and you get +500.

**Santa Claus** flies an armoured rocket sleigh with candy cane cannons. He has the same three phases as the Magma Titan, and takes turns with these attacks:

| Attack | What happens | How to dodge |
|---|---|---|
| Present Rain | A fan of red presents that blink white and then burst into four sparks each | Stay away from the presents when they blink |
| Candy Cane Boomerangs | Spinning candy canes fly down from both cannons, turn at the bottom of the screen and come back. Four instead of two in the last phase | Move between them, and watch out for them on the way back |
| Reindeer Rush | Blinking yellow marks at the top, then reindeer straight down, always one in your lane | Move to a lane without a mark, or shoot them (1 hit) |
| Sleigh Dash (from phase 2) | Santa stops and shakes between two blinking red lines, then dives all the way down and flies back up | Leave the lane between the lines |

When he is defeated, the sleigh bursts into presents and candy canes, and you get +500 and a "MERRY CHRISTMAS!".

Aliens home in on your ship, enemy UFOs zigzag down, and meteors streak in diagonally; shots pass straight through meteors, so dodge them.

World 3 enemies:

| Enemy | Hits | Behaviour |
|---|---|---|
| Spore pod | 1 | Drifts down slowly and bursts into 4 slow spores when shot. The spores are deadly right at the burst but get less dangerous the further they travel, and vanish after about 30 pixels. They can be shot (no bonus). |
| Bio-drone | 2 | Small beetle craft that always flies in formation: a V of 5, a snake of 6 in a sine wave, or a pincer of 3 from each side that closes in on the middle |
| Leech | 1 | Homes in on your ship. It does not kill: it latches on ("SHAKE!") and slows your sideways movement until you shake it off by steering left and right, or the twin ship or a smart bomb removes it |
| Jelly sentinel | 3 | Sways down and leaves a deadly stinging trail that shots pass through. Invulnerable (also to the laser) while it glows white |
| Mimic | 2 | Looks like a yellow sun, but goes straight down instead of floating in a wave. Close to your ship it turns into a biting creature that chases you. At most two per level; flying into it kills you |

## Development

Planned features and known issues are listed in [BACKLOG.md](BACKLOG.md).

Requires the .NET 11 SDK.

```powershell
dotnet watch
```

To test a specific level, add `?level=N` to the address, for example `?level=3` for world 3, `?level=4` for the Asteroid Storm or `?level=5` for Cosmic Christmas.

### Architecture

The game itself (graphics, sound and real-time game logic) is plain JavaScript in `wwwroot/game.js`, because the canvas and game loop belong there. Everything around it is Blazor WebAssembly:

| File | Role |
|------|------|
| `wwwroot/index.html` | Host page: loads `game.js`, then Blazor, and registers the service worker |
| `Program.cs` | Starts Blazor and registers `HighscoreService` and `SettingsService` for dependency injection |
| `App.razor`, `Layout/MainLayout.razor` | Router and a layout without menus; `Pages/NotFound.razor` handles unknown addresses |
| `Pages/Home.razor` | The only page: canvas, touch buttons, high score list and settings. Keeps the page state (start screen, playing, game over) |
| `Components/HighscoreList.razor` | Top 10 list and name entry, shown over the canvas |
| `Components/SettingsPanel.razor` | Settings panel; every change is saved right away |
| `Services/HighscoreService.cs` | Shows the shared top 10 from the API; always keeps a local copy in localStorage and falls back to it offline. Scores that could not be sent are queued and retried on the next load |
| `wwwroot/appsettings.json` | `ApiUrl`: address of the high score API. Empty means a local list only |
| `api/` | Cloudflare Worker with a D1 (SQLite) database for the shared high score list (see below) |
| `Services/SettingsService.cs` | Stores the settings in localStorage and passes them to the game |
| `wwwroot/css/app.css` | Layout of the canvas, touch buttons and the panels over the game |

JS interop goes both ways:

- **C# to JavaScript:** `Home.razor` calls `startGame(dotnetRef, best)` once after the first render, and `SettingsService` calls `applySettings` whenever the settings change. The services read and write localStorage through `IJSRuntime`.
- **JavaScript to C#:** the game calls `OnPlay`, `OnGameOver(score, level, durationMs)` and `OnOpenSettings` on `Home.razor` through the `DotNetObjectReference`. `durationMs` is the playing time, which the API uses to reject implausible scores.

### High score API

The shared list is a small Cloudflare Worker (`api/src/index.ts`) with a D1 database. Players give a name of up to 8 letters; there are no accounts.

```
 Browser (GitHub Pages)                                  Cloudflare
┌─────────────────────────────────────────────┐        ┌───────────────────────┐
│ game.js ──OnGameOver(score, level, ms)──┐   │        │ Worker                │
│                                         ▼   │  HTTPS │  GET  /api/scores     │
│ Home.razor ──► HighscoreService ────────────┼───────►│  POST /api/scores     │
│                    │                        │        │        │              │
│                    ▼                        │        │        ▼              │
│              localStorage                   │        │   D1 (SQLite)         │
│  lab.highscores          (local top 10)     │        │   table scores        │
│  lab.highscores.pending  (unsent scores)    │        └───────────────────────┘
└─────────────────────────────────────────────┘
```

How `HighscoreService` uses the two lists:

| Moment | What happens |
|--------|--------------|
| Page load | The local list is read from localStorage and the game starts right away with the local record as HI. Only then are queued scores sent and the shared top 10 fetched (3 s timeout each); the list on screen switches to the shared one when it arrives |
| Game over | The name prompt appears if the score is in the top 3 of the shared list **or** the local list, so the local list stays up to date as a fallback |
| Name entered | The score is always saved locally first, then posted with a new `clientId`. The highlighted row is the rank from the server; if the server cannot be reached, the local list is shown with the score highlighted there, and the score is queued |
| Server unreachable | The local list is shown. Queued scores are sent once on the next page load; rejected ones (4xx) are dropped, others (429, 5xx, network errors) stay in the queue |

The HI value in the game is the local record, so the new-record sound marks a personal best, not a world record.

`ApiUrl` in `wwwroot/appsettings.json` selects the server (`appsettings.Development.json` points to `wrangler dev` on `localhost:8787`); if it is empty, only the local list is used.

| Endpoint | Does |
|----------|------|
| `GET /api/scores` | Top 10 as `[{name, score, level, date}]` |
| `POST /api/scores` | Body `{name, score, level, durationMs, clientId}`. Returns `{rank}` (0-based, or -1 if outside the top 10). `clientId` is a GUID per score: a resend of the same score returns 200 with its rank instead of a duplicate |

The game runs entirely in the browser, so cheating cannot be fully prevented. The API makes it harder: it validates the name and numbers, rejects scores that are too high for the playing time (422), allows at most 5 scores per minute per IP (429; the IP is stored only as a salted hash), and only answers CORS requests from GitHub Pages and `localhost`.

Run it locally (Node.js 22 or later):

```powershell
cd api; npm ci; npx wrangler d1 migrations apply space-viber --local; npm run dev
```

`dotnet watch` then uses `http://localhost:8787/` from `wwwroot/appsettings.Development.json`.

One-time setup for production:

1. Create a Cloudflare account, then run `npx wrangler d1 create space-viber` in `api/` and put the `database_id` in `api/wrangler.toml`.
2. Run `npx wrangler secret put IP_SALT` with a random string.
3. Add `CLOUDFLARE_API_TOKEN` (with Workers and D1 edit rights) and `CLOUDFLARE_ACCOUNT_ID` as secrets in the GitHub repository.
4. After the first deploy, put the Worker address (`https://space-viber-api.<subdomain>.workers.dev/`) in `ApiUrl` in `wwwroot/appsettings.json`.

The app is a PWA: `manifest.webmanifest` and the service worker make it installable and playable offline. The service worker only caches files in published Release builds (`service-worker.published.js`); during development it does nothing. A new version takes over as soon as it is installed (`skipWaiting`), and `index.html` then reloads the page automatically, but only on the start or game over screen, never during a game or while a name or settings are being entered.

On every push to `main`, GitHub Actions (`.github/workflows/pages.yml`) first tests, migrates and deploys the API, then runs the app tests, builds and publishes to GitHub Pages. If a test fails, nothing is published.

### Tests

Requires Node.js 22 or later for the JavaScript tests.

```powershell
dotnet test tests/SpaceViber.Tests
```

```powershell
node --test tests/js/game.test.mjs
```

```powershell
cd api; npm test
```

- `tests/SpaceViber.Tests`: xUnit and bUnit tests for the services and Razor components. bUnit's fake JS runtime stands in for `localStorage` and the game.
- `api/test`: Vitest tests for the Worker, run inside the Workers runtime with a local D1 database (`@cloudflare/vitest-plugin`).
- `tests/js`: tests for the game logic, using Node's built-in test runner without extra packages. `harness.mjs` runs `game.js` with a fake browser (canvas, Web Audio, events) and simulated time, and `startGame` returns a small handle to the game state for the tests.

To measure coverage, add `--collect "XPlat Code Coverage"` to `dotnet test`, or `--experimental-test-coverage` to `node --test`.
