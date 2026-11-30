using System.Text.Json;
using Bunit;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using SpaceViber.Components;
using SpaceViber.Pages;
using SpaceViber.Services;

namespace SpaceViber.Tests;

public class HighscoreListTests : BunitContext
{
    static readonly HighscoreEntry[] Two = [new("AAA", 1234, 2, DateTime.Now), new("BB", 56, 1, DateTime.Now)];

    public HighscoreListTests() => JSInterop.Mode = JSRuntimeMode.Loose; // FocusAsync m.m.

    [Fact]
    public void Shows_rows_with_rank_name_padded_score_and_level()
    {
        var cut = Render<HighscoreList>(p => p.Add(x => x.Entries, Two));
        var cells = cut.FindAll("li")[0].QuerySelectorAll("span").Select(s => s.TextContent);
        Assert.Equal(["1.", "AAA", "001234", "L2"], cells);
        Assert.Equal(2, cut.FindAll("li").Count);
    }

    [Fact]
    public void Empty_list_shows_placeholder()
    {
        var cut = Render<HighscoreList>(p => p.Add(x => x.Entries, []));
        Assert.Equal("NO SCORES YET", cut.Find("li.empty").TextContent);
    }

    [Fact]
    public void Highlights_new_entry()
    {
        var cut = Render<HighscoreList>(p => p.Add(x => x.Entries, Two).Add(x => x.Highlight, 1));
        Assert.Contains("BB", cut.Find("li.me").TextContent);
    }

    [Theory]
    [InlineData(true, "hs-title")]
    [InlineData(false, "hs-over")]
    public void Placement_class_depends_on_screen(bool onTitle, string css)
    {
        var cut = Render<HighscoreList>(p => p.Add(x => x.Entries, Two).Add(x => x.OnTitle, onTitle));
        Assert.Contains(css, cut.Find(".hs").ClassList);
    }

    [Theory]
    [InlineData("abcdefghi", "ABCDEFGH")]   // versaler, max 8 tecken
    [InlineData("a-b", "AB")]     // bara bokstäver och siffror
    [InlineData("  ", "???")]     // tomt namn
    public void Name_entry_cleans_name(string typed, string expected)
    {
        string? saved = null;
        var cut = Render<HighscoreList>(p => p.Add(x => x.Entries, Two).Add(x => x.NameEntry, true)
            .Add(x => x.OnName, (string n) => saved = n));

        Assert.Empty(cut.FindAll("li")); // listan döljs under namninmatningen
        cut.Find("#hs-name").Input(typed);
        cut.Find("form").Submit();
        Assert.Equal(expected, saved);
    }
}

public class SettingsPanelTests : BunitContext
{
    readonly SettingsService settings;

    public SettingsPanelTests()
    {
        JSInterop.Mode = JSRuntimeMode.Loose; // localStorage ger null = standardvärden
        settings = new SettingsService(JSInterop.JSRuntime);
        Services.AddSingleton(settings);
    }

    GameSettings Saved() => JsonSerializer.Deserialize<GameSettings>((string)JSInterop.Invocations["localStorage.setItem"][^1].Arguments[1]!)!;

    [Fact]
    public void Shows_current_values()
    {
        var cut = Render<SettingsPanel>();
        Assert.Equal("SOUND 100%", cut.Find("label span").TextContent);
        Assert.Equal("100", cut.Find("input[type=range]").GetAttribute("value"));
    }

    [Fact]
    public void Volume_change_is_saved_and_applied()
    {
        var cut = Render<SettingsPanel>();
        cut.Find("input[type=range]").Input("0");

        Assert.Equal("SOUND OFF", cut.Find("label span").TextContent);
        Assert.Equal(0, Saved().Volume);
        JSInterop.VerifyInvoke("applySettings");
    }

    [Fact]
    public void Vibration_and_buttons_are_saved()
    {
        var cut = Render<SettingsPanel>();
        cut.Find("input[type=checkbox]").Change(false);
        cut.Find("select").Change(TouchButtons.Never.ToString());

        var s = Saved();
        Assert.False(s.Vibration);
        Assert.Equal(TouchButtons.Never, s.Buttons);
    }

    [Fact]
    public void Close_button_calls_callback()
    {
        var closed = false;
        var cut = Render<SettingsPanel>(p => p.Add(x => x.OnClose, () => closed = true));
        cut.Find(".settings-close").Click();
        Assert.True(closed);
    }
}

public class HomeTests : BunitContext
{
    public HomeTests()
    {
        JSInterop.Mode = JSRuntimeMode.Loose;
        Services.AddScoped(sp => new HighscoreService(sp.GetRequiredService<IJSRuntime>())); // utan server: bara lokal lista
        Services.AddScoped<SettingsService>();
    }

    void Stored(params (string Name, int Score)[] rows) =>
        JSInterop.Setup<string?>("localStorage.getItem", "lab.highscores")
            .SetResult(JsonSerializer.Serialize(rows.Select(r => new HighscoreEntry(r.Name, r.Score, 1, DateTime.Now))));

    [Fact]
    public void Starts_game_with_best_score_and_applies_settings()
    {
        Stored(("AAA", 900), ("BBB", 100));
        var cut = Render<Home>();

        var start = JSInterop.VerifyInvoke("startGame");
        Assert.Equal(900, start.Arguments[1]);
        JSInterop.VerifyInvoke("applySettings");
        Assert.NotNull(cut.Find(".hs-title"));
        Assert.NotNull(cut.Find(".gear"));
    }

    [Fact]
    public async Task Play_hides_list_and_gear()
    {
        var cut = Render<Home>();
        await cut.InvokeAsync(() => cut.Instance.OnPlay());
        Assert.Empty(cut.FindAll(".hs"));
        Assert.Empty(cut.FindAll(".gear"));
    }

    [Fact]
    public async Task Game_over_with_qualifying_score_asks_for_name_and_saves_it()
    {
        Stored(("AAA", 900));
        var cut = Render<Home>();
        await cut.InvokeAsync(() => cut.Instance.OnPlay());
        await cut.InvokeAsync(() => cut.Instance.OnGameOver(500, 2, 60_000));

        cut.Find("#hs-name").Input("zed");
        cut.Find("form").Submit();

        var me = cut.Find("li.me");
        Assert.Contains("ZED", me.TextContent);
        Assert.Contains("000500", me.TextContent);
        Assert.Contains("L2", me.TextContent);
        Assert.Contains(cut.Find(".hs").ClassList, c => c == "hs-over");
    }

    [Fact]
    public async Task Game_over_with_zero_score_shows_list_without_name_entry()
    {
        var cut = Render<Home>();
        await cut.InvokeAsync(() => cut.Instance.OnGameOver(0, 1, 1_000));
        Assert.Empty(cut.FindAll("#hs-name"));
        Assert.NotNull(cut.Find(".hs-over"));
    }

    [Fact]
    public async Task Settings_open_from_gear_and_from_game_and_close_again()
    {
        var cut = Render<Home>();
        cut.Find(".gear").Click();
        Assert.NotNull(cut.Find("#settings"));
        Assert.Empty(cut.FindAll(".hs")); // panelen ersätter listan

        cut.Find(".settings-close").Click();
        Assert.Empty(cut.FindAll("#settings"));

        await cut.InvokeAsync(() => cut.Instance.OnOpenSettings()); // tangenten S i spelet
        Assert.NotNull(cut.Find("#settings"));
    }

    [Fact]
    public void Failing_game_start_does_not_crash_page()
    {
        JSInterop.SetupVoid("startGame", _ => true).SetException(new Microsoft.JSInterop.JSException("game.js saknas"));
        var cut = Render<Home>();
        Assert.NotNull(cut.Find("canvas#game"));
    }
}
