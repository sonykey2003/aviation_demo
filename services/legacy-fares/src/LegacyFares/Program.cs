using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Security.Cryptography;
using LegacyFares.Chaos;
using LegacyFares.Contracts;
using LegacyFares.Fares;
using LegacyFares.Http;
using LegacyFares.Logging;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Logging.Console;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

var builder = WebApplication.CreateBuilder(args);

var serviceName = Env("OTEL_SERVICE_NAME", "legacy-fares");
var serviceVersion = Env("SERVICE_VERSION", "3.1.7");
var deploymentEnvironment = Env("DEPLOYMENT_ENVIRONMENT", "non-prod");
var team = Env("SERVICE_TEAM", "revenue-management");
var businessUnit = Env("BUSINESS_UNIT", "commercial");
var port = EnvInt("PORT", 8085);

builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.Configure<JsonOptions>(o => { o.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase; });

builder.Logging.ClearProviders();
builder.Logging.AddConsole(options => options.FormatterName = JsonLineConsoleFormatter.FormatterName);
builder.Logging.AddConsoleFormatter<JsonLineConsoleFormatter, ConsoleFormatterOptions>();

builder.Services.AddSingleton(sp => new ActivitySource("legacy-fares"));
builder.Services.AddSingleton(sp => new Meter("legacy-fares"));
builder.Services.AddHttpClient("chaos").ConfigureHttpClient(c => c.Timeout = TimeSpan.FromSeconds(1));
builder.Services.AddSingleton<FareCalculator>();
builder.Services.AddSingleton<CpuBurner>();
builder.Services.AddSingleton<FareRepository>();
builder.Services.AddSingleton<ChaosDecisions>();
builder.Services.AddSingleton<ChaosFlagsClient>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<ChaosFlagsClient>());
builder.Services.AddHostedService<SchemaInitService>();

builder.Services
    .AddOpenTelemetry()
    .ConfigureResource(
        rb =>
        {
            rb.AddService(serviceName: serviceName, serviceVersion: serviceVersion);
            rb.AddAttributes(
                new Dictionary<string, object>
                {
                    ["deployment.environment"] = deploymentEnvironment,
                    ["team"] = team,
                    ["business.unit"] = businessUnit,
                    ["service.namespace"] = "straits-air"
                });
            foreach (var kv in ParseExtraAttributes(Env("OTEL_RESOURCE_ATTRIBUTES_EXTRA", "")))
            {
                rb.AddAttributes(new[] { new KeyValuePair<string, object>(kv.Key, kv.Value) });
            }
        })
    .WithTracing(
        t =>
        {
            t.AddAspNetCoreInstrumentation(o => o.Filter = ctx => ctx.Request.Path != "/healthz");
            t.AddHttpClientInstrumentation();
            t.AddSource("legacy-fares");
            t.AddSource("MySqlConnector");
            t.AddOtlpExporter();
        })
    .WithMetrics(
        m =>
        {
            m.AddAspNetCoreInstrumentation();
            m.AddHttpClientInstrumentation();
            m.AddRuntimeInstrumentation();
            m.AddMeter("legacy-fares");
            m.AddMeter("MySqlConnector");
            m.AddOtlpExporter();
        });
builder.Logging.AddOpenTelemetry(o => { o.AddOtlpExporter(); });

var app = builder.Build();

app.UseMiddleware<TraceHeadersMiddleware>();

app.MapGet("/healthz", async (FareRepository repo, ChaosFlagsClient chaos, CpuBurner cpuBurner) =>
{
    var status = repo.IsReady ? "ok" : "degraded";
    var db = await repo.PingAsync() ? "ok" : "down";
    if (db == "down")
    {
        status = "degraded";
    }

    return Results.Json(
        new
        {
            service = serviceName,
            version = serviceVersion,
            status,
            environment = deploymentEnvironment,
            activeFaults = chaos.ActiveScenarios(),
            time = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"),
            details = new { db, cpuBurnThreads = cpuBurner.ActiveThreads }
        });
});

app.MapGet("/api/fares/deals", async (HttpContext http, FareRepository repo, ChaosFlagsClient chaos, ChaosDecisions decisions, ILoggerFactory loggerFactory, [AsParameters] DealsQuery query) =>
{
    var limit = query.Limit is < 1 or > 20 ? 8 : query.Limit ?? 8;
    var origin = string.IsNullOrWhiteSpace(query.Origin) ? "SIN" : query.Origin.Trim().ToUpperInvariant();
    var injected = TryInjectError(http, chaos, decisions, loggerFactory.CreateLogger("LegacyFares.Chaos"));
    if (injected is not null)
    {
        return injected;
    }

    var deals = await repo.GetDealsAsync(origin, limit);
    return Results.Json(new DealsResponse(origin, "SGD", deals));
});

app.MapPost("/internal/fares/quote", async (HttpContext http, QuoteRequest request, FareRepository repo, ChaosFlagsClient chaos, ChaosDecisions decisions, ILoggerFactory loggerFactory) =>
{
    if (request.Dates is null || request.Dates.Count == 0 || request.FlightNos is null || request.FlightNos.Count == 0)
    {
        return ErrorResults.Json(http, 400, "VALIDATION_ERROR", "dates and flightNos are required");
    }

    var injected = TryInjectError(http, chaos, decisions, loggerFactory.CreateLogger("LegacyFares.Chaos"));
    if (injected is not null)
    {
        return injected;
    }

    var response = await repo.QuoteAsync(request);
    return Results.Json(response);
});

app.MapPost("/internal/admin/seed", async (HttpContext http, SeedRequest request, FareRepository repo) =>
{
    var adminToken = Env("INTERNAL_ADMIN_TOKEN", "");
    if (string.IsNullOrEmpty(adminToken))
    {
        return ErrorResults.Json(http, 503, "ADMIN_TOKEN_NOT_CONFIGURED", "Internal admin token is not configured");
    }

    var token = http.Request.Headers["X-Admin-Token"].ToString();
    if (!FixedTimeEquals(adminToken, token))
    {
        return ErrorResults.Json(http, 401, "UNAUTHORIZED", "Invalid admin token");
    }

    var result = await repo.SeedAsync(request);
    return Results.Json(new { routeFares = result.RouteFares, deals = result.Deals });
});

app.Run();

return;

static IResult? TryInjectError(HttpContext http, ChaosFlagsClient chaos, ChaosDecisions decisions, ILogger logger)
{
    var fault = chaos.GetFault("errors");
    if (fault is null)
    {
        return null;
    }

    var errorRate = fault.GetDouble("errorRate", 0.3);
    var statusCode = fault.GetInt("statusCode", 500);
    if (!decisions.ShouldInject(errorRate))
    {
        return null;
    }

    var activity = Activity.Current;
    if (activity is not null)
    {
        activity.SetTag("chaos.scenario", "legacy-fares-errors");
        activity.SetTag("chaos.injected", true);
        activity.SetTag("chaos.fault", "errors");
        activity.SetTag("chaos.param.error_rate", errorRate);
        activity.SetTag("chaos.param.status_code", statusCode);
        activity.SetStatus(ActivityStatusCode.Error);
    }

    logger.LogError(new TimeoutException("Fare engine timeout (legacy)"), "Injected chaos error response for scenario {Scenario}", "legacy-fares-errors");
    http.Items[TraceHeadersMiddleware.ChaosScenarioItemKey] = "legacy-fares-errors";
    return ErrorResults.Json(http, statusCode, "CHAOS_INJECTED_ERROR", "Fare engine timeout (legacy)", "legacy-fares-errors");
}

static bool FixedTimeEquals(string expected, string actual)
{
    var left = System.Text.Encoding.UTF8.GetBytes(expected);
    var right = System.Text.Encoding.UTF8.GetBytes(actual);
    if (left.Length != right.Length)
    {
        return false;
    }

    return CryptographicOperations.FixedTimeEquals(left, right);
}

static string Env(string key, string fallback)
{
    var value = Environment.GetEnvironmentVariable(key);
    return string.IsNullOrWhiteSpace(value) ? fallback : value;
}

static int EnvInt(string key, int fallback)
{
    var value = Environment.GetEnvironmentVariable(key);
    return int.TryParse(value, out var parsed) ? parsed : fallback;
}

static Dictionary<string, string> ParseExtraAttributes(string input)
{
    var result = new Dictionary<string, string>(StringComparer.Ordinal);
    if (string.IsNullOrWhiteSpace(input))
    {
        return result;
    }

    foreach (var part in input.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
    {
        var idx = part.IndexOf('=');
        if (idx <= 0 || idx >= part.Length - 1)
        {
            continue;
        }

        result[part[..idx]] = part[(idx + 1)..];
    }

    return result;
}
