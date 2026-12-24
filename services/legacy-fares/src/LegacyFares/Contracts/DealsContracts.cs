namespace LegacyFares.Contracts;

public sealed record DealsResponse(string Origin, string Currency, IReadOnlyList<DealItem> Deals);

public sealed record DealItem(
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
    string Theme);

public sealed class DealsQuery
{
    public string? Origin { get; set; }
    public int? Limit { get; set; }
}

