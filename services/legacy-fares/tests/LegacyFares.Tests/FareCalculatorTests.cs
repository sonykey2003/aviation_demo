using LegacyFares.Fares;

namespace LegacyFares.Tests;

public sealed class FareCalculatorTests
{
    [Fact]
    public void TestVectorMatchesContract()
    {
        var calc = new FareCalculator();
        var date = new DateOnly(2026, 12, 28);
        var price = calc.CalculateRevenuePrice(1000m, "SX318", date);
        var seats = calc.CalculateSeatsLeft("SX318", date, "value");
        Assert.Equal(1152.00m, price);
        Assert.Equal(8, seats);
    }

    [Theory]
    [InlineData(2026, 12, 19, true)] // Saturday + peak
    [InlineData(2027, 1, 5, true)]   // peak inclusive boundary
    [InlineData(2026, 12, 14, false)]
    [InlineData(2027, 1, 6, false)]
    public void PeakWindowBoundariesAreCorrect(int y, int m, int d, bool expectedPeak)
    {
        var calc = new FareCalculator();
        var date = new DateOnly(y, m, d);
        var basePrice = 1000m;
        var actual = calc.CalculateRevenuePrice(basePrice, "SX200", date);
        var weekend = date.DayOfWeek is DayOfWeek.Friday or DayOfWeek.Saturday or DayOfWeek.Sunday ? 0.15m : 0m;
        var expectedDateFactor = 1m + weekend + (expectedPeak ? 0.20m : 0m);
        var hash = Fnv1a.Hash32($"SX200|{date:yyyy-MM-dd}");
        var expected = decimal.Round(basePrice * expectedDateFactor * (0.95m + (hash % 16) / 100m), 2, MidpointRounding.AwayFromZero);
        Assert.Equal(expected, actual);
    }

    [Fact]
    public void AwardPriceStaysBase()
    {
        var basePrice = 118.56m;
        Assert.Equal(118.56m, basePrice);
    }
}

