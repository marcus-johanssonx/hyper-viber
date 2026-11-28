# Hyper-Viber

Ett C64-inspirerat rymdspel byggt med Blazor WebAssembly som PWA.

**Spela:** https://marcus-johanssonx.github.io/hyper-viber/

Spelet kan installeras som app via webbläsarens meny ("Installera app" eller "Lägg till på hemskärmen") och fungerar sedan utan nät.

## Så spelar du

- **Styr:** tryck på vänster/höger halva av skärmen, eller piltangenterna.
- **Skjut:** varje tryck skjuter, eller mellanslag / pil upp.
- Väj för asteroider, planeter och satelliter. Små stenar och satelliter går att skjuta sönder.

| Power-up | Effekt |
|----------|--------|
| Gul sol | Stora skott i 10 sek, som också biter på planeter |
| Röd sol | Spridda skott (framåt + snett åt sidorna) i 10 sek |
| Cyan kristall | Laser i 5 sek som spränger allt med en träff |
| Flygande tefat (skjut ner) | Odödlig i 10 sek |

## Utveckling

Kräver .NET SDK 11.

```powershell
dotnet watch
```

Hela spelet ligger i `wwwroot/game.js` och startas från `Pages/Home.razor` via JS interop. Vid varje push till `main` bygger GitHub Actions (`.github/workflows/pages.yml`) och publicerar till GitHub Pages.
