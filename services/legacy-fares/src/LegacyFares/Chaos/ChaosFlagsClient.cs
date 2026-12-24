using System.Diagnostics;
using System.Text.Json;
using LegacyFares.Http;

namespace LegacyFares.Chaos;

public sealed class ChaosFlagsClient : BackgroundService
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<ChaosFlagsClient> _logger;
    private readonly CpuBurner _cpuBurner;
    private readonly string _chaosControlUrl;
    private readonly int _pollMs;
    private readonly int _staleMs;
    private readonly object _gate = new();
    private readonly ActivitySource _activitySource;
    private DateTimeOffset _lastSuccess = DateTimeOffset.MinValue;
    private Dictionary<string, FaultState> _faults = new(StringComparer.Ordinal);
    private bool _cpuRunning;

    public ChaosFlagsClient(
        IHttpClientFactory httpClientFactory,
        ILogger<ChaosFlagsClient> logger,
        CpuBurner cpuBurner,
        ActivitySource activitySource)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
        _cpuBurner = cpuBurner;
        _activitySource = activitySource;
        _chaosControlUrl = Env("CHAOS_CONTROL_URL", "http://chaos-control:8090");
        _pollMs = EnvInt("CHAOS_POLL_INTERVAL_MS", 5000);
        _staleMs = EnvInt("CHAOS_STALE_AFTER_MS", 15000);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await PollOnce(stoppingToken);
            await Task.Delay(TimeSpan.FromMilliseconds(_pollMs), stoppingToken);
        }
    }

    public IReadOnlyList<string> ActiveScenarios()
    {
        if (IsStale())
        {
            return Array.Empty<string>();
        }

        lock (_gate)
        {
            return _faults.Values.Where(x => x.Enabled).Select(x => x.Scenario).ToArray();
        }
    }

    public FaultState? GetFault(string flagKey)
    {
        if (IsStale())
        {
            return null;
        }

        lock (_gate)
        {
            if (_faults.TryGetValue(flagKey, out var fault) && fault.Enabled)
            {
                return fault;
            }
        }

        return null;
    }

    private async Task PollOnce(CancellationToken cancellationToken)
    {
        try
        {
            var client = _httpClientFactory.CreateClient("chaos");
            var response = await client.GetAsync($"{_chaosControlUrl}/api/chaos/flags/legacy-fares", cancellationToken);
            response.EnsureSuccessStatusCode();
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(body);
            var parsed = ParseFaults(doc.RootElement);
            lock (_gate)
            {
                _faults = parsed;
                _lastSuccess = DateTimeOffset.UtcNow;
            }

            ApplyCpuFault();
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Chaos flag poll failed");
            if (IsStale())
            {
                _cpuBurner.Stop();
                _cpuRunning = false;
            }
        }
    }

    private Dictionary<string, FaultState> ParseFaults(JsonElement root)
    {
        var result = new Dictionary<string, FaultState>(StringComparer.Ordinal)
        {
            ["cpuSpike"] = FaultState.Disabled("legacy-fares-cpu", "cpuSpike"),
            ["errors"] = FaultState.Disabled("legacy-fares-errors", "errors")
        };
        if (!root.TryGetProperty("faults", out var faults) || faults.ValueKind != JsonValueKind.Object)
        {
            return result;
        }

        foreach (var prop in faults.EnumerateObject())
        {
            var enabled = prop.Value.GetPropertyOrDefault("enabled", false);
            var scenario = prop.Value.GetPropertyOrDefault("scenario", "");
            var paramsNode = prop.Value.GetPropertyOrDefaultElement("params");
            var values = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (paramsNode.ValueKind == JsonValueKind.Object)
            {
                foreach (var p in paramsNode.EnumerateObject())
                {
                    values[p.Name] = p.Value.ValueKind switch
                    {
                        JsonValueKind.Number when p.Value.TryGetInt32(out var i) => i,
                        JsonValueKind.Number when p.Value.TryGetDouble(out var d) => d,
                        JsonValueKind.True => true,
                        JsonValueKind.False => false,
                        JsonValueKind.String => p.Value.GetString() ?? string.Empty,
                        _ => p.Value.ToString()
                    };
                }
            }

            result[prop.Name] = new FaultState(scenario, prop.Name, enabled, values);
        }

        return result;
    }

    private bool IsStale()
    {
        lock (_gate)
        {
            return DateTimeOffset.UtcNow - _lastSuccess > TimeSpan.FromMilliseconds(_staleMs);
        }
    }

    private void ApplyCpuFault()
    {
        var fault = GetFault("cpuSpike");
        if (fault is null)
        {
            if (_cpuRunning)
            {
                using var span = _activitySource.StartActivity("chaos.inject", ActivityKind.Internal);
                span?.SetTag("chaos.scenario", "legacy-fares-cpu");
                span?.SetTag("chaos.injected", true);
                span?.SetTag("chaos.fault", "cpuSpike");
                span?.SetTag("chaos.state", "stopped");
            }
            _cpuBurner.Stop();
            _cpuRunning = false;
            return;
        }

        var threads = fault.GetInt("threads", 1);
        var duty = fault.GetInt("dutyPercent", 90);
        if (!_cpuRunning)
        {
            using var span = _activitySource.StartActivity("chaos.inject", ActivityKind.Internal);
            span?.SetTag("chaos.scenario", "legacy-fares-cpu");
            span?.SetTag("chaos.injected", true);
            span?.SetTag("chaos.fault", "cpuSpike");
            span?.SetTag("chaos.state", "started");
            span?.SetTag("chaos.param.threads", threads);
            span?.SetTag("chaos.param.duty_percent", duty);
        }
        _cpuBurner.Configure(threads, duty);
        _cpuRunning = true;
    }

    private static string Env(string key, string fallback)
    {
        var value = Environment.GetEnvironmentVariable(key);
        return string.IsNullOrWhiteSpace(value) ? fallback : value;
    }

    private static int EnvInt(string key, int fallback)
    {
        var value = Environment.GetEnvironmentVariable(key);
        return int.TryParse(value, out var parsed) ? parsed : fallback;
    }
}

public sealed record FaultState(string Scenario, string FlagKey, bool Enabled, IReadOnlyDictionary<string, object> Params)
{
    public static FaultState Disabled(string scenario, string flagKey) => new(scenario, flagKey, false, new Dictionary<string, object>());

    public int GetInt(string key, int fallback)
    {
        if (!Params.TryGetValue(key, out var value))
        {
            return fallback;
        }

        return value switch
        {
            int i => i,
            long l => (int)l,
            double d => (int)Math.Round(d),
            string s when int.TryParse(s, out var parsed) => parsed,
            _ => fallback
        };
    }

    public double GetDouble(string key, double fallback)
    {
        if (!Params.TryGetValue(key, out var value))
        {
            return fallback;
        }

        return value switch
        {
            double d => d,
            float f => f,
            int i => i,
            long l => l,
            string s when double.TryParse(s, out var parsed) => parsed,
            _ => fallback
        };
    }
}

