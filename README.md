# Hyper-Viber

A C64-inspired space game built with Blazor WebAssembly as a PWA.

**Play:** https://marcus-johanssonx.github.io/hyper-viber/

The game can be installed as an app from the browser menu ("Install app" or "Add to Home screen") and then works offline.

## How to play

- **Steer:** tap the left/right half of the screen, or use the arrow keys (up/down moves forward and back).
- **Shoot:** every tap fires, or press space.
- Dodge asteroids, planets and satellites. Small rocks and satellites can be shot to pieces.

| Power-up | Effect |
|----------|--------|
| Yellow sun | Big shots for 10 s that can also break planets |
| Red sun | Spread shots (forward + diagonally to the sides) for 10 s |
| Cyan crystal | Laser for 5 s that destroys everything in one hit |
| Flying saucer (shoot it down) | Invincible for 10 s |

## Development

Requires the .NET 11 SDK.

```powershell
dotnet watch
```

The whole game lives in `wwwroot/game.js` and is started from `Pages/Home.razor` via JS interop. On every push to `main`, GitHub Actions (`.github/workflows/pages.yml`) builds and publishes to GitHub Pages.
