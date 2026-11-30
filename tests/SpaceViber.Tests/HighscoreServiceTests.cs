using System.Text.Json;
using Bunit;
using Microsoft.JSInterop;
using SpaceViber.Services;

namespace SpaceViber.Tests;

// bUnits fejkade JS-runtime används som IJSRuntime, så localStorage-anropen kan styras och kontrolleras
public class HighscoreServiceTests : BunitContext
{
    const string Key = "lab.highscores", OldKey = "lab.highscore";

    HighscoreService CreateService(string? stored = null, string? old = null)
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetResult(stored);
        JSInterop.Setup<string?>("localStorage.getItem", OldKey).SetResult(old);
        JSInterop.SetupVoid("localStorage.setItem", _ => true).SetVoidResult();
        JSInterop.SetupVoid("localStorage.removeItem", _ => true).SetVoidResult();
        return new HighscoreService(JSInterop.JSRuntime);
    }

    static string Json(params (string Name, int Score)[] rows) =>
        JsonSerializer.Serialize(rows.Select(r => new HighscoreEntry(r.Name, r.Score, 1, DateTime.Now)));

    List<HighscoreEntry> LastSaved() =>
        JsonSerializer.Deserialize<List<HighscoreEntry>>((string)JSInterop.Invocations["localStorage.setItem"][^1].Arguments[1]!)!;

    [Fact]
    public async Task Empty_storage_gives_empty_list()
    {
        var service = CreateService();
        Assert.Empty(await service.GetAsync());
    }

    [Fact]
    public async Task Loads_saved_list()
    {
        var service = CreateService(Json(("AAA", 500), ("BBB", 300)));
        var list = await service.GetAsync();
        Assert.Equal(["AAA", "BBB"], list.Select(e => e.Name));
    }

    [Fact]
    public async Task Corrupt_json_gives_empty_list_instead_of_crash()
    {
        var service = CreateService("{inte json");
        Assert.Empty(await service.GetAsync());
    }

    [Fact]
    public async Task Blocked_local_storage_gives_empty_list()
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetException(new JSException("blocked"));
        var service = new HighscoreService(JSInterop.JSRuntime);
        Assert.Empty(await service.GetAsync());
    }

    [Fact]
    public async Task Old_single_record_is_migrated_and_old_key_removed()
    {
        var service = CreateService(old: "7777");
        var list = await service.GetAsync();

        var entry = Assert.Single(list);
        Assert.Equal(("---", 7777, 1), (entry.Name, entry.Score, entry.Level));
        Assert.Equal(7777, Assert.Single(LastSaved()).Score);
        Assert.Equal(OldKey, JSInterop.VerifyInvoke("localStorage.removeItem").Arguments[0]);
    }

    [Fact]
    public async Task Concurrent_calls_share_one_load()
    {
        // Regression: Home.razor anropar GetAsync två gånger innan den första inläsningen är klar
        var service = CreateService(Json(("AAA", 500)));
        var lists = await Task.WhenAll(service.GetAsync(), service.GetAsync());
        Assert.All(lists, l => Assert.Single(l));
        Assert.Single(JSInterop.Invocations["localStorage.getItem"], i => (string?)i.Arguments[0] == Key);
    }

    [Theory]
    [InlineData(0, false)]   // noll poäng räknas aldrig
    [InlineData(1, true)]    // färre än tre på listan
    public async Task Qualifies_when_list_not_full(int score, bool expected)
    {
        var service = CreateService(Json(("AAA", 500)));
        Assert.Equal(expected, await service.QualifiesAsync(score));
    }

    [Theory]
    [InlineData(800, false)] // lika med tredjeplatsen räcker inte
    [InlineData(801, true)]
    public async Task Full_list_requires_beating_third_place(int score, bool expected)
    {
        var full = Enumerable.Range(1, HighscoreService.MaxEntries).Reverse().Select(i => ($"P{i}", i * 100)).ToArray();
        var service = CreateService(Json(full));
        Assert.Equal(expected, await service.QualifiesAsync(score));
    }

    [Fact]
    public async Task Add_sorts_descending_returns_position_and_saves()
    {
        var service = CreateService(Json(("AAA", 500), ("CCC", 100)));
        var pos = await service.AddAsync("BBB", 300, 2, 60_000);

        Assert.Equal(1, pos);
        Assert.Equal(["AAA", "BBB", "CCC"], (await service.GetAsync()).Select(e => e.Name));
        var saved = LastSaved();
        Assert.Equal(["AAA", "BBB", "CCC"], saved.Select(e => e.Name));
        Assert.Equal(2, saved[1].Level);
    }

    [Fact]
    public async Task List_is_capped_at_max_entries()
    {
        var full = Enumerable.Range(1, HighscoreService.MaxEntries).Reverse().Select(i => ($"P{i}", i * 100)).ToArray();
        var service = CreateService(Json(full));
        var pos = await service.AddAsync("TOP", 5000, 1, 60_000);

        var list = await service.GetAsync();
        Assert.Equal(0, pos);
        Assert.Equal(HighscoreService.MaxEntries, list.Count);
        Assert.DoesNotContain(list, e => e.Score == 100); // sämsta platsen föll bort
    }

    [Fact]
    public async Task Failed_save_keeps_list_in_memory()
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetResult(null);
        JSInterop.Setup<string?>("localStorage.getItem", OldKey).SetResult(null);
        JSInterop.SetupVoid("localStorage.setItem", _ => true).SetException(new JSException("full"));
        var service = new HighscoreService(JSInterop.JSRuntime);

        await service.AddAsync("AAA", 100, 1, 60_000);
        Assert.Single(await service.GetAsync());
    }
}
