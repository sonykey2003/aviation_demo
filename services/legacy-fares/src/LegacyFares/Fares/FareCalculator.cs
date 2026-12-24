namespace LegacyFares.Fares;

public sealed class FareCalculator
{
    public decimal CalculateRevenuePrice(decimal basePrice, string flightNo, DateOnly departureDate)
    {
        var dateFactor = CalculateDateFactor(departureDate);
        var flightFactor = CalculateFlightFactor(flightNo, departureDate);
        var raw = basePrice * dateFactor * flightFactor;
        return decimal.Round(raw, 2, MidpointRounding.AwayFromZero);
    }

    public int CalculateSeatsLeft(string flightNo, DateOnly departureDate, string fareFamily)
    {
        var hash = Fnv1a.Hash32($"{flightNo}|{departureDate:yyyy-MM-dd}|{fareFamily}");
        return 1 + (int)(hash % 9);
    }

    private static decimal CalculateDateFactor(DateOnly date)
    {
        var factor = 1.00m;
        var dow = date.DayOfWeek;
        if (dow is DayOfWeek.Friday or DayOfWeek.Saturday or DayOfWeek.Sunday)
        {
            factor += 0.15m;
        }

        if (IsPeak(date))
        {
            factor += 0.20m;
        }

        return factor;
    }

    private static decimal CalculateFlightFactor(string flightNo, DateOnly date)
    {
        var hash = Fnv1a.Hash32($"{flightNo}|{date:yyyy-MM-dd}");
        return 0.95m + (hash % 16) / 100m;
    }

    private static bool IsPeak(DateOnly date)
    {
        return (date.Month == 12 && date.Day >= 15) || (date.Month == 1 && date.Day <= 5);
    }
}

