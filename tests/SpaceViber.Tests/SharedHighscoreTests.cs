using System.Net;
using System.Text;
using System.Text.Json;
using Bunit;
using SpaceViber.Services;

namespace SpaceViber.Tests;

// Gemensam lista via servern: en fejkad HttpMessageHandler står för Workern
public class SharedHighscoreTests : BunitContext
{
    const string Key = "lab.highscores", PendingKey = "lab.highscores.pending";

    sealed class FakeServer : HttpMessageHandler
    {
        public bool Down;
        public HttpStatusCode PostStatus = HttpStatusCode.Created;
        public int Rank;
        public List<HighscoreEntry> Top = [];
        public List<string> Posts = [];
        public int Requests;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
        {
            Requests++;
            if (Down) throw new HttpRequestException("nere");
            if (req.Method == HttpMethod.Get) return Json(HttpStatusCode.OK, Top);
            Posts.Add(await req.Content!.ReadAsStringAsync(ct));
            return Json(PostStatus, new { rank = Rank });
        }

        static HttpResponseMessage Json(HttpStatusCode code, object body) =>
            new(code) { Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json") };
    }

    readonly FakeServer server = new();

    HighscoreService CreateService(string? local = null, string? pending = null)
    {
        JSInterop.Setup<string?>("localStorage.getItem", Key).SetResult(local);
        JSInterop.Setup<string?>("localStorage.getItem", "lab.highscore").SetResult(null);
        JSInterop.Setup<string?>("localStorage.getItem", PendingKey).SetResult(pending);
        JSInterop.SetupVoid("localStorage.setItem", _ => true).SetVoidResult();
        JSInterop.SetupVoid("localStorage.removeItem", _ => true).SetVoidResult();
        return new HighscoreService(JSInterop.JSRuntime, new HttpClient(server) { BaseAddress = new Uri("https://api.test/") });
    }

    static string LocalJson(params (string Name, int Score)[] rows) =>
        JsonSerializer.Serialize(rows.Select(r => new HighscoreEntry(r.Name, r.Score, 1, DateTime.Now)));

    [Fact]
    public async Task Shows_shared_list_when_server_answers()
    {
        server.Top = [new("SRV", 9000, 3, DateTime.Now)];
        var service = CreateService(LocalJson(("LOC", 100)));
        Assert.Equal(["LOC"], (await service.GetAsync()).Select(e => e.Name)); // startar med den lokala utan att vänta på nätet
        Assert.Equal(0, server.Requests);

        await service.RefreshAsync();
        Assert.Equal(["SRV"], (await service.GetAsync()).Select(e => e.Name));
    }

    [Fact]
    public async Task Score_that_only_fits_local_list_still_qualifies_and_is_saved_locally()
    {
        server.Top = [.. Enumerable.Range(1, HighscoreService.MaxEntries).Select(i => new HighscoreEntry("SRV", 20_000, 1, DateTime.Now))];
        server.Rank = -1;
        var service = CreateService(LocalJson(("LOC", 100)));
        await service.RefreshAsync();

        Assert.True(await service.QualifiesAsync(5_000));
        Assert.Equal(-1, await service.AddAsync("ZED", 5_000, 1, 60_000)); // inte med på den gemensamma listan
        var saved = JsonSerializer.Deserialize<List<HighscoreEntry>>((string)JSInterop.Invocations["localStorage.setItem"].Last(i => (string)i.Arguments[0]! == Key).Arguments[1]!)!;
        Assert.Equal(["ZED", "LOC"], saved.Select(e => e.Name));
    }

    [Fact]
    public async Task Score_that_fits_neither_list_does_not_qualify()
    {
        server.Top = [.. Enumerable.Range(1, HighscoreService.MaxEntries).Select(i => new HighscoreEntry("SRV", 20_000, 1, DateTime.Now))];
        var local = Enumerable.Range(1, HighscoreService.MaxEntries).Select(i => ("LOC", 10_000)).ToArray();
        var service = CreateService(LocalJson(local));
        await service.RefreshAsync();

        Assert.False(await service.QualifiesAsync(5_000));
    }

    [Fact]
    public async Task Falls_back_to_local_list_when_server_is_down()
    {
        server.Down = true;
        var service = CreateService(LocalJson(("LOC", 100)));
        await service.RefreshAsync();
        Assert.Equal(["LOC"], (await service.GetAsync()).Select(e => e.Name));
    }

    [Fact]
    public async Task Add_posts_score_with_duration_and_uses_rank_from_server()
    {
        var service = CreateService();
        server.Rank = 2;
        var pos = await service.AddAsync("ZED", 500, 2, 61_000);

        Assert.Equal(2, pos);
        var sent = JsonDocument.Parse(server.Posts.Single()).RootElement;
        Assert.Equal("ZED", sent.GetProperty("name").GetString());
        Assert.Equal(61_000, sent.GetProperty("durationMs").GetInt32());
        Assert.True(Guid.TryParse(sent.GetProperty("clientId").GetString(), out _));
        JSInterop.VerifyInvoke("localStorage.setItem"); // sparas lokalt också
    }

    [Fact]
    public async Task Add_while_offline_shows_local_list_and_queues_score()
    {
        var service = CreateService(LocalJson(("LOC", 900)));
        await service.GetAsync();
        server.Down = true;

        var pos = await service.AddAsync("ZED", 500, 1, 60_000);

        Assert.Equal(1, pos);
        Assert.Equal(["LOC", "ZED"], (await service.GetAsync()).Select(e => e.Name));
        var queued = JSInterop.Invocations["localStorage.setItem"].Single(i => (string)i.Arguments[0]! == PendingKey);
        Assert.Contains("ZED", (string)queued.Arguments[1]!);
    }

    [Fact]
    public async Task Queued_score_is_sent_on_next_load_and_queue_cleared()
    {
        var service = CreateService(pending: """[{"Name":"OLD","Score":300,"Level":1,"DurationMs":60000,"ClientId":"6f1c2a1e-0000-4000-8000-000000000001"}]""");
        await service.RefreshAsync();

        Assert.Contains("OLD", server.Posts.Single());
        Assert.Contains("6f1c2a1e-0000-4000-8000-000000000001", server.Posts.Single()); // samma id, så servern känner igen en dubblett
        JSInterop.VerifyInvoke("localStorage.removeItem");
    }

    [Fact]
    public async Task Rejected_score_is_not_queued_again()
    {
        server.PostStatus = HttpStatusCode.UnprocessableEntity;
        var service = CreateService();
        var pos = await service.AddAsync("ZED", 999_999, 1, 1_000);

        Assert.Equal(-1, pos);
        Assert.DoesNotContain(JSInterop.Invocations["localStorage.setItem"], i => (string)i.Arguments[0]! == PendingKey);
    }
}
