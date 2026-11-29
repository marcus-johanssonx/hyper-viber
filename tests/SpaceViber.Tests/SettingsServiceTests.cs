using System.Text.Json;
using Bunit;
using Microsoft.JSInterop;
using SpaceViber.Services;

namespace SpaceViber.Tests;

public class SettingsServiceTests : BunitContext
{
    const string Key = "lab.settings";

    SettingsService CreateService(string? stored = null)
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetResult(stored);
        JSInterop.SetupVoid("localStorage.setItem", _ => true).SetVoidResult();
        JSInterop.SetupVoid("applySettings", _ => true).SetVoidResult();
        return new SettingsService(JSInterop.JSRuntime);
    }

    [Fact]
    public async Task Defaults_when_nothing_saved()
    {
        var s = await CreateService().GetAsync();
        Assert.Equal((100, true, TouchButtons.Auto), (s.Volume, s.Vibration, s.Buttons));
    }

    [Fact]
    public async Task Loads_saved_settings()
    {
        var stored = JsonSerializer.Serialize(new GameSettings { Volume = 30, Vibration = false, Buttons = TouchButtons.Never });
        var s = await CreateService(stored).GetAsync();
        Assert.Equal((30, false, TouchButtons.Never), (s.Volume, s.Vibration, s.Buttons));
    }

    [Theory]
    [InlineData("{trasig")]
    [InlineData("null")]
    public async Task Bad_data_gives_defaults(string stored)
    {
        var s = await CreateService(stored).GetAsync();
        Assert.Equal(100, s.Volume);
    }

    [Fact]
    public async Task Blocked_local_storage_gives_defaults()
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetException(new JSException("blocked"));
        var s = await new SettingsService(JSInterop.JSRuntime).GetAsync();
        Assert.Equal(100, s.Volume);
    }

    [Fact]
    public async Task Get_returns_same_instance_so_bindings_edit_it()
    {
        var service = CreateService();
        Assert.Same(await service.GetAsync(), await service.GetAsync());
    }

    [Theory]
    [InlineData(-10, 0)]
    [InlineData(150, 100)]
    [InlineData(40, 40)]
    public async Task Save_clamps_volume(int set, int expected)
    {
        var service = CreateService();
        (await service.GetAsync()).Volume = set;
        await service.SaveAsync();

        var saved = JsonSerializer.Deserialize<GameSettings>((string)JSInterop.VerifyInvoke("localStorage.setItem").Arguments[1]!)!;
        Assert.Equal(expected, saved.Volume);
    }

    [Fact]
    public async Task Save_sends_settings_to_game_in_js_format()
    {
        var service = CreateService();
        var s = await service.GetAsync();
        s.Volume = 60; s.Vibration = false; s.Buttons = TouchButtons.Always;
        await service.SaveAsync();

        var arg = JsonSerializer.Serialize(JSInterop.VerifyInvoke("applySettings").Arguments[0]);
        Assert.Equal("""{"volume":60,"vibration":false,"buttons":"always"}""", arg);
    }

    [Fact]
    public async Task Failing_js_does_not_throw()
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetResult(null);
        JSInterop.SetupVoid("localStorage.setItem", _ => true).SetException(new JSException("full"));
        JSInterop.SetupVoid("applySettings", _ => true).SetException(new JSException("not loaded"));
        var service = new SettingsService(JSInterop.JSRuntime);

        await service.SaveAsync(); // ska inte kasta
    }
}
