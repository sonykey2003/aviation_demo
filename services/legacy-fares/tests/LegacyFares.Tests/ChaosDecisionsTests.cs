using LegacyFares.Chaos;

namespace LegacyFares.Tests;

public sealed class ChaosDecisionsTests
{
    [Fact]
    public void ProbabilityEdges()
    {
        var decisions = new ChaosDecisions();
        Assert.False(decisions.ShouldInject(0.0));
        Assert.True(decisions.ShouldInject(1.0));
    }

    [Fact]
    public void StatusCodeSelection()
    {
        var decisions = new ChaosDecisions();
        Assert.Equal(500, decisions.SelectStatusCode(500));
        Assert.Equal(503, decisions.SelectStatusCode(503));
        Assert.Equal(500, decisions.SelectStatusCode(504));
    }
}

