using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using Microsoft.JSInterop;
using SpaceViber;
using SpaceViber.Services;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

builder.Services.AddScoped(sp => new HttpClient { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) });
// ApiUrl i wwwroot/appsettings.json pekar på Workern med den gemensamma listan; tom = bara lokal lista
var apiUrl = builder.Configuration["ApiUrl"];
builder.Services.AddScoped(sp => new HighscoreService(sp.GetRequiredService<IJSRuntime>(),
    string.IsNullOrWhiteSpace(apiUrl) ? null : new HttpClient { BaseAddress = new Uri(apiUrl) }));
builder.Services.AddScoped<SettingsService>();

await builder.Build().RunAsync();
