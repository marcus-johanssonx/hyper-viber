using System.Text.Json;
using Microsoft.JSInterop;

namespace SpaceViber.Services;

public record HighscoreEntry(string Name, int Score, int Level, DateTime Date);

/// <summary>Topp 10-listan, sparad som JSON i webbläsarens localStorage.</summary>
public class HighscoreService(IJSRuntime js)
{
    public const int MaxEntries = 10;
    const string Key = "lab.highscores";
    const string OldKey = "lab.highscore"; // tidigare sparades bara ett rekord

    List<HighscoreEntry>? entries;
    Task? loading; // samma inläsning delas om flera anropar samtidigt

    public async Task<IReadOnlyList<HighscoreEntry>> GetAsync()
    {
        await (loading ??= LoadAsync());
        return entries!; // SaveAsync byter ut listan, så returnera alltid den aktuella
    }

    async Task LoadAsync()
    {
        entries = [];
        try
        {
            var json = await js.InvokeAsync<string?>("localStorage.getItem", Key);
            if (json is not null) entries = JsonSerializer.Deserialize<List<HighscoreEntry>>(json) ?? [];

            // Flytta med det gamla enskilda rekordet in i listan första gången
            var old = await js.InvokeAsync<string?>("localStorage.getItem", OldKey);
            if (int.TryParse(old, out var oldScore) && oldScore > 0)
            {
                entries.Add(new HighscoreEntry("---", oldScore, 1, DateTime.Now));
                await SaveAsync();
                await js.InvokeVoidAsync("localStorage.removeItem", OldKey);
            }
        }
        catch (Exception ex) when (ex is JSException or JsonException)
        {
            // localStorage blockerad (t.ex. privat läge) eller trasig data: spela vidare med tom lista
        }
    }

    public async Task<bool> QualifiesAsync(int score)
    {
        var list = await GetAsync();
        return score > 0 && (list.Count < MaxEntries || score > list[^1].Score);
    }

    /// <summary>Lägger till en placering och returnerar dess plats (0-baserad) i listan.</summary>
    public async Task<int> AddAsync(string name, int score, int level)
    {
        await GetAsync();
        var entry = new HighscoreEntry(name, score, level, DateTime.Now);
        entries!.Add(entry);
        await SaveAsync();
        return entries.IndexOf(entry);
    }

    async Task SaveAsync()
    {
        entries = [.. entries!.OrderByDescending(e => e.Score).Take(MaxEntries)];
        try { await js.InvokeVoidAsync("localStorage.setItem", Key, JsonSerializer.Serialize(entries)); }
        catch (JSException) { } // går inte att spara: listan finns kvar tills sidan laddas om
    }
}
