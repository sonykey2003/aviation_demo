namespace LegacyFares.Chaos;

public sealed class ChaosDecisions
{
    public bool ShouldInject(double probability)
    {
        if (probability <= 0) return false;
        if (probability >= 1) return true;
        return Random.Shared.NextDouble() < probability;
    }

    public int SelectStatusCode(int configured, int defaultCode = 500)
    {
        return configured is 500 or 503 ? configured : defaultCode;
    }
}

