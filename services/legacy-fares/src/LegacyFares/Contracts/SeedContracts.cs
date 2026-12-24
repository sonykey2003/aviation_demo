namespace LegacyFares.Contracts;

public sealed record SeedRequest(IReadOnlyList<RouteFareSeed> RouteFares, IReadOnlyList<DealSeed> Deals);

public sealed record RouteFareSeed(
    string Origin,
    string Destination,
    string Cabin,
    string FareFamily,
    decimal BasePrice,
    int? MilesRequired,
    string Currency);

public sealed record DealSeed(
    string DealId,
    string Origin,
    string Destination,
    string DestinationCity,
    string Country,
    string Cabin,
    decimal FromPrice,
    string Currency,
    string ValidUntil,
    string TravelFrom,
    string TravelTo,
    string Theme,
    int SortOrder);

public sealed record SeedResult(int RouteFares, int Deals);

