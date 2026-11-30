using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.JSInterop;

namespace SpaceViber.Services;

public record HighscoreEntry(string Name, int Score, int Level, DateTime Date);

/// <summary>
/// Topp 10-listan. Med en <paramref name="api"/> visas den gemensamma listan från servern;
/// går servern inte att nå visas den lokala listan i localStorage, som alltid sparas som reserv.
/// </summary>
public class HighscoreService(IJSRuntime js, HttpClient? api = null)
{
    public const int MaxEntries = 10;
    public const int NameRanks = 3; // bara de tre bästa får skriva sitt namn
    const string Key = "lab.highscores";
    const string OldKey = "lab.highscore"; // tidigare sparades bara ett rekord
    const string PendingKey = "lab.highscores.pending"; // resultat som inte kom fram till servern
    const string ApiPath = "api/scores";
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(3);

    // ClientId gör att servern känner igen ett omskickat resultat (svaret kom aldrig fram) och inte sparar det två gånger
    record PendingScore(string Name, int Score, int Level, int DurationMs, Guid ClientId);

    List<HighscoreEntry> local = [];
    List<HighscoreEntry>? shared; // null = servern nås inte (eller ingen server konfigurerad)
    Task? loading; // samma inläsning delas om flera anropar samtidigt

    /// <summary>Den visade listan. Väntar bara på localStorage; den gemensamma listan hämtas av <see cref="RefreshAsync"/>.</summary>
    public async Task<IReadOnlyList<HighscoreEntry>> GetAsync()
    {
        await (loading ??= LoadAsync());
        return shared ?? local; // byts ut vid varje ändring, så returnera alltid den aktuella
    }

    async Task LoadAsync()
    {
        try
        {
            var json = await js.InvokeAsync<string?>("localStorage.getItem", Key);
            if (json is not null) local = JsonSerializer.Deserialize<List<HighscoreEntry>>(json) ?? [];

            // Flytta med det gamla enskilda rekordet in i listan första gången
            var old = await js.InvokeAsync<string?>("localStorage.getItem", OldKey);
            if (int.TryParse(old, out var oldScore) && oldScore > 0)
            {
                local.Add(new HighscoreEntry("---", oldScore, 1, DateTime.Now));
                await SaveLocalAsync();
                await js.InvokeVoidAsync("localStorage.removeItem", OldKey);
            }
        }
        catch (Exception ex) when (ex is JSException or JsonException)
        {
            // localStorage blockerad (t.ex. privat läge) eller trasig data: spela vidare med tom lista
        }
    }

    /// <summary>
    /// Skickar köade resultat och hämtar den gemensamma listan. Körs efter att spelet startat,
    /// så att ett långsamt nät inte håller upp titelskärmen.
    /// </summary>
    public async Task RefreshAsync()
    {
        if (api is null) return;
        await GetAsync();
        await SendPendingAsync();
        await FetchSharedAsync();
    }

    async Task FetchSharedAsync()
    {
        try
        {
            using var cts = new CancellationTokenSource(Timeout);
            shared = await api!.GetFromJsonAsync<List<HighscoreEntry>>(ApiPath, cts.Token);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            shared = null; // offline: visa den lokala listan
        }
    }

    /// <summary>Platsar resultatet på den gemensamma eller den lokala listan? Den lokala ska hållas aktuell som reserv.</summary>
    public async Task<bool> QualifiesAsync(int score)
    {
        await GetAsync();
        return score > 0 && (Fits(local) || (shared is not null && Fits(shared)));

        bool Fits(List<HighscoreEntry> list) => list.Count < NameRanks || score > list[NameRanks - 1].Score;
    }

    /// <summary>Lägger till en placering och returnerar dess plats (0-baserad) i den visade listan, eller -1.</summary>
    public async Task<int> AddAsync(string name, int score, int level, int durationMs)
    {
        await GetAsync();
        var entry = new HighscoreEntry(name, score, level, DateTime.Now);
        local.Add(entry);
        await SaveLocalAsync(); // lokalt först, så att inget försvinner om servern inte svarar

        if (api is not null)
        {
            var pending = new PendingScore(name, score, level, durationMs, Guid.NewGuid());
            if (await PostAsync(pending) is { } rank)
            {
                await FetchSharedAsync();
                if (shared is not null) return rank;
            }
            else
            {
                await QueueAsync(pending);
                shared = null; // servern nås inte: visa den lokala listan där resultatet finns med
            }
        }
        return local.IndexOf(entry);
    }

    /// <summary>Skickar ett resultat. Ger platsen, -1 om servern avvisade det, eller null om servern inte nåddes.</summary>
    async Task<int?> PostAsync(PendingScore p)
    {
        try
        {
            using var cts = new CancellationTokenSource(Timeout);
            using var res = await api!.PostAsJsonAsync(ApiPath, p, cts.Token);
            if ((int)res.StatusCode is 429 or >= 500) return null; // försök igen senare
            if (!res.IsSuccessStatusCode) return -1; // ogiltigt eller orimligt: lönar sig inte att skicka igen
            var body = await res.Content.ReadFromJsonAsync<JsonElement>(cts.Token);
            return body.TryGetProperty("rank", out var r) ? r.GetInt32() : -1;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return null;
        }
    }

    async Task<List<PendingScore>> ReadPendingAsync()
    {
        try
        {
            var json = await js.InvokeAsync<string?>("localStorage.getItem", PendingKey);
            return json is null ? [] : JsonSerializer.Deserialize<List<PendingScore>>(json) ?? [];
        }
        catch (Exception ex) when (ex is JSException or JsonException) { return []; }
    }

    async Task WritePendingAsync(List<PendingScore> list)
    {
        try
        {
            if (list.Count == 0) await js.InvokeVoidAsync("localStorage.removeItem", PendingKey);
            else await js.InvokeVoidAsync("localStorage.setItem", PendingKey, JsonSerializer.Serialize(list));
        }
        catch (JSException) { } // går inte att spara: resultatet finns ändå i den lokala listan
    }

    async Task QueueAsync(PendingScore p) => await WritePendingAsync([.. await ReadPendingAsync(), p]);

    /// <summary>Ett försök per sidladdning att skicka resultat som inte kom fram förra gången.</summary>
    async Task SendPendingAsync()
    {
        var pending = await ReadPendingAsync();
        if (pending.Count == 0) return;
        var left = new List<PendingScore>();
        foreach (var p in pending)
            if (await PostAsync(p) is null) left.Add(p);
        await WritePendingAsync(left);
    }

    async Task SaveLocalAsync()
    {
        local = [.. local.OrderByDescending(e => e.Score).Take(MaxEntries)];
        try { await js.InvokeVoidAsync("localStorage.setItem", Key, JsonSerializer.Serialize(local)); }
        catch (JSException) { } // går inte att spara: listan finns kvar tills sidan laddas om
    }
}
