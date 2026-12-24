using System.Diagnostics;

namespace LegacyFares.Http;

public sealed class TraceHeadersMiddleware
{
    public const string ChaosScenarioItemKey = "chaos.scenario";
    private readonly RequestDelegate _next;
    private readonly string _serviceName;

    public TraceHeadersMiddleware(RequestDelegate next)
    {
        _next = next;
        _serviceName = Environment.GetEnvironmentVariable("OTEL_SERVICE_NAME") ?? "legacy-fares";
    }

    public async Task Invoke(HttpContext context, Chaos.ChaosFlagsClient chaosFlags)
    {
        var cpuFault = chaosFlags.GetFault("cpuSpike");
        if (cpuFault is not null && Activity.Current is { } span)
        {
            span.SetTag("chaos.scenario", cpuFault.Scenario);
            span.SetTag("chaos.injected", true);
            span.SetTag("chaos.fault", "cpuSpike");
            span.SetTag("chaos.param.threads", cpuFault.GetInt("threads", 1));
            span.SetTag("chaos.param.duty_percent", cpuFault.GetInt("dutyPercent", 90));
        }

        context.Response.OnStarting(
            state =>
            {
                var httpContext = (HttpContext)state;
                var activity = Activity.Current;
                var traceId = activity?.TraceId.ToString() ?? string.Empty;
                var spanId = activity?.SpanId.ToString() ?? string.Empty;
                httpContext.Response.Headers["X-Trace-Id"] = traceId;
                httpContext.Response.Headers["X-Service-Name"] = _serviceName;
                if (!string.IsNullOrEmpty(traceId) && !string.IsNullOrEmpty(spanId))
                {
                    httpContext.Response.Headers["Server-Timing"] = $"traceparent;desc=\"00-{traceId}-{spanId}-01\"";
                }

                if (httpContext.Items.TryGetValue(ChaosScenarioItemKey, out var value) &&
                    value is string scenario &&
                    !string.IsNullOrWhiteSpace(scenario))
                {
                    httpContext.Response.Headers["X-Chaos-Scenario"] = scenario;
                }

                return Task.CompletedTask;
            },
            context);

        await _next(context);
    }
}

