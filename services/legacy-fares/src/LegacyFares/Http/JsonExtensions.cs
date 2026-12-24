using System.Text.Json;

namespace LegacyFares.Http;

internal static class JsonExtensions
{
    public static bool GetPropertyOrDefault(this JsonElement element, string name, bool fallback)
    {
        return element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True
            ? true
            : element.TryGetProperty(name, out value) && value.ValueKind == JsonValueKind.False
                ? false
                : fallback;
    }

    public static string GetPropertyOrDefault(this JsonElement element, string name, string fallback)
    {
        return element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() ?? fallback
            : fallback;
    }

    public static JsonElement GetPropertyOrDefaultElement(this JsonElement element, string name)
    {
        return element.TryGetProperty(name, out var value) ? value : default;
    }
}

