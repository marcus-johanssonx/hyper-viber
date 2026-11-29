using System.Text.Json;
using Microsoft.JSInterop;

namespace SpaceViber.Services;

public enum TouchButtons { Auto, Always, Never }

public class GameSettings
{
    public int Volume { get; set; } = 100;          // 0–100, 0 = tyst
    public bool Vibration { get; set; } = true;     // bara Android stöder vibration från webben
    public TouchButtons Buttons { get; set; } = TouchButtons.Auto;
}

/// <summary>Spelets inställningar, sparade i localStorage och skickade till game.js.</summary>
public class SettingsService(IJSRuntime js)
{
    const string Key = "lab.settings";
    GameSettings? settings;

    public async Task<GameSettings> GetAsync()
    {
        if (settings is not null) return settings;
        try
        {
            var json = await js.InvokeAsync<string?>("localStorage.getItem", Key);
            settings = json is null ? new() : JsonSerializer.Deserialize<GameSettings>(json) ?? new();
        }
        catch (Exception ex) when (ex is JSException or JsonException)
        {
            settings = new(); // blockerad lagring eller trasig data: standardvärden
        }
        return settings;
    }

    /// <summary>Sparar och skickar inställningarna till spelet.</summary>
    public async Task SaveAsync()
    {
        var s = await GetAsync();
        s.Volume = Math.Clamp(s.Volume, 0, 100);
        try { await js.InvokeVoidAsync("localStorage.setItem", Key, JsonSerializer.Serialize(s)); }
        catch (JSException) { } // går inte att spara: gäller ändå tills sidan laddas om
        await ApplyAsync();
    }

    public async Task ApplyAsync()
    {
        var s = await GetAsync();
        try { await js.InvokeVoidAsync("applySettings", new { volume = s.Volume, vibration = s.Vibration, buttons = s.Buttons.ToString().ToLowerInvariant() }); }
        catch (JSException) { }
    }
}
