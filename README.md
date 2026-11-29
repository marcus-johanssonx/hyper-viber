# Hyper-Viber

A C64-inspired space game built with Blazor WebAssembly as a PWA.

**Play:** https://marcus-johanssonx.github.io/hyper-viber/

The game can be installed as an app from the browser menu ("Install app" or "Add to Home screen") and then works offline.

## How to play

- **Steer:** arrow keys left/right, and up/down to move forward and back. The ship can never leave the screen. On touch screens, tap the left/right half of the screen.
- **Shoot:** press space, or tap the screen.
- Dodge asteroids, planets and satellites. The game speeds up the further you fly, up to a top speed.

### Scoring

You earn points for the distance you fly. Shooting things down gives bonus points:

| Target | Bonus |
|--------|-------|
| Small rock, satellite, small planet, flying saucer | +10 |
| End boss | +100 |

Your best score is saved in the browser as the high score.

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

### Levels

1. **The level:** fly a set distance (about 40 seconds) while the speed increases.
2. **End of the level:** the ship slows down and only small obstacles appear: small rocks, small planets (normal shots break them in two hits) and satellites. Power-ups keep coming.
3. **End boss:** an enemy ship twice your size glides in, patrols from side to side and fires aimed shots at you. It takes 40 hits (big shots count double, laser hits count four times). A red bar shows its health.
4. **Black hole:** when the boss is destroyed, everything stops, a black hole opens and your ship is pulled into it.
5. **Next level:** begins with the ship back at the start position.

## Development

Requires the .NET 11 SDK.

```powershell
dotnet watch
```

The whole game lives in `wwwroot/game.js` and is started from `Pages/Home.razor` via JS interop. On every push to `main`, GitHub Actions (`.github/workflows/pages.yml`) builds and publishes to GitHub Pages.
