using System.Text.Json;
using LegacyFares.Logging;

namespace LegacyFares.Tests;

public sealed class JsonFormatterTests
{
    [Fact]
    public void WritesRequiredKeysAndEmptyTraceWithoutActivity()
    {
        var json =
            JsonLineConsoleFormatter.FormatJson(
                level: "INFO",
                logger: "LegacyFares.Tests",
                message: "hello world",
                exception: null,
                traceId: string.Empty,
                spanId: string.Empty);
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        Assert.Equal("INFO", root.GetProperty("level").GetString());
        Assert.Equal("hello world", root.GetProperty("message").GetString());
        Assert.Equal(string.Empty, root.GetProperty("trace_id").GetString());
        Assert.Equal(string.Empty, root.GetProperty("span_id").GetString());
        Assert.True(root.TryGetProperty("service", out _));
        Assert.True(root.TryGetProperty("version", out _));
        Assert.True(root.TryGetProperty("environment", out _));
    }
}

