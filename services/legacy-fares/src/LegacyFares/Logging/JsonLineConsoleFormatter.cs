using System.Diagnostics;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Console;

namespace LegacyFares.Logging;

public sealed class JsonLineConsoleFormatter : ConsoleFormatter
{
    public const string FormatterName = "straits-json";

    public JsonLineConsoleFormatter()
        : base(FormatterName)
    {
    }

    public override void Write<TState>(
        in global::Microsoft.Extensions.Logging.Abstractions.LogEntry<TState> logEntry,
        IExternalScopeProvider? scopeProvider,
        TextWriter textWriter)
    {
        var activity = Activity.Current;
        var json =
            FormatJson(
                logEntry.LogLevel.ToString().ToUpperInvariant(),
                logEntry.Category,
                logEntry.Formatter?.Invoke(logEntry.State, logEntry.Exception) ?? logEntry.State?.ToString(),
                logEntry.Exception,
                activity?.TraceId.ToString() ?? string.Empty,
                activity?.SpanId.ToString() ?? string.Empty);
        textWriter.WriteLine(json);
    }

    public static string FormatJson(
        string level,
        string logger,
        string? message,
        Exception? exception,
        string traceId,
        string spanId)
    {
        var payload = new Dictionary<string, object?>
        {
            ["timestamp"] = DateTime.UtcNow.ToString("O"),
            ["level"] = level,
            ["service"] = Environment.GetEnvironmentVariable("OTEL_SERVICE_NAME") ?? "legacy-fares",
            ["version"] = Environment.GetEnvironmentVariable("SERVICE_VERSION") ?? "3.1.7",
            ["environment"] = Environment.GetEnvironmentVariable("DEPLOYMENT_ENVIRONMENT") ?? "non-prod",
            ["logger"] = logger,
            ["message"] = message,
            ["trace_id"] = traceId,
            ["span_id"] = spanId
        };

        if (exception is not null)
        {
            payload["error.type"] = exception.GetType().Name;
            payload["error.message"] = exception.Message;
            payload["error.stack"] = exception.ToString();
        }

        return JsonSerializer.Serialize(payload);
    }
}

