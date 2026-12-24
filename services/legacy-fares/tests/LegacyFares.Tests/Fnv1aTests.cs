using LegacyFares.Fares;

namespace LegacyFares.Tests;

public sealed class Fnv1aTests
{
    [Fact]
    public void ContractVectorsMatch()
    {
        Assert.Equal(2166136261u, Fnv1a.Hash32(string.Empty));
        Assert.Equal(2802742022u, Fnv1a.Hash32("K7Q2XZ"));
        Assert.Equal(31329473u, Fnv1a.Hash32("SX318|2026-12-28"));
        Assert.Equal(3738803164u, Fnv1a.Hash32("SX318|2026-12-28|value"));
    }
}

