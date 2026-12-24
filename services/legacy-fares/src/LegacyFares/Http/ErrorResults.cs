using System.Diagnostics;

namespace LegacyFares.Http;

public static class ErrorResults
{
    public static IResult Json(
        HttpContext context,
        int status,
        string code,
        string message,
        string? chaos = null,
        object? details = null)
    {
        var traceId = Activity.Current?.TraceId.ToString() ?? string.Empty;
        var payload =
            new
            {
                error = new
                {
                    code,
                    message,
                    status,
                    traceId,
                    service = Environment.GetEnvironmentVariable("OTEL_SERVICE_NAME") ?? "legacy-fares",
                    chaos,
                    details
                }
            };
        if (!string.IsNullOrWhiteSpace(chaos))
        {
            context.Items[TraceHeadersMiddleware.ChaosScenarioItemKey] = chaos;
        }

        return Results.Json(payload, statusCode: status);
    }
}

