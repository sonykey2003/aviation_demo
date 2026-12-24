using System.Text.Json;
using LegacyFares.Contracts;

namespace LegacyFares.Tests;

public sealed class ContractsSerializationTests
{
    [Fact]
    public void QuoteContractsSerializeInCamelCase()
    {
        var response =
            new QuoteResponse(
                "SGD",
                "SIN",
                "LHR",
                "economy",
                false,
                new[]
                {
                    new QuoteItem("2026-12-28", "SX318", "value", 1152.00m, null, 8)
                });
        var json =
            JsonSerializer.Serialize(
                response,
                new JsonSerializerOptions
                {
                    PropertyNamingPolicy = JsonNamingPolicy.CamelCase
                });
        Assert.Contains("\"flightNo\":\"SX318\"", json);
        Assert.Contains("\"fareFamily\":\"value\"", json);
        Assert.Contains("\"milesRequired\":null", json);
    }
}

