namespace LegacyFares.Contracts;

public sealed record QuoteRequest(
    string Origin,
    string Destination,
    string Cabin,
    bool Award,
    IReadOnlyList<string> Dates,
    IReadOnlyList<string> FlightNos);

public sealed record QuoteResponse(
    string Currency,
    string Origin,
    string Destination,
    string Cabin,
    bool Award,
    IReadOnlyList<QuoteItem> Quotes);

public sealed record QuoteItem(
    string Date,
    string FlightNo,
    string FareFamily,
    decimal Price,
    int? MilesRequired,
    int SeatsLeft);

