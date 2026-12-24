using System.Data;
using System.Diagnostics;
using System.Diagnostics.Metrics;
using LegacyFares.Contracts;
using MySqlConnector;

namespace LegacyFares.Fares;

public sealed class FareRepository
{
    private readonly ILogger<FareRepository> _logger;
    private readonly FareCalculator _calculator;
    private readonly Meter _meter;
    private readonly Counter<long> _quotesCounter;
    private readonly string _connectionString;

    public FareRepository(ILogger<FareRepository> logger, FareCalculator calculator, Meter meter)
    {
        _logger = logger;
        _calculator = calculator;
        _meter = meter;
        _quotesCounter = _meter.CreateCounter<long>("fares.quotes");
        _connectionString = BuildConnectionString();
    }

    public bool IsReady { get; private set; }

    public async Task InitializeUntilReadyAsync(CancellationToken cancellationToken)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(180);
        while (!cancellationToken.IsCancellationRequested)
        {
            try
            {
                await EnsureSchemaAsync(cancellationToken);
                IsReady = true;
                _logger.LogInformation("legacy-fares schema ready");
                return;
            }
            catch (Exception ex)
            {
                IsReady = false;
                _logger.LogWarning(ex, "Waiting for MySQL schema initialization");
                if (DateTimeOffset.UtcNow >= deadline)
                {
                    _logger.LogError(ex, "Schema initialization deadline exceeded");
                    return;
                }

                await Task.Delay(TimeSpan.FromSeconds(5), cancellationToken);
            }
        }
    }

    public async Task<bool> PingAsync()
    {
        try
        {
            await using var conn = new MySqlConnection(_connectionString);
            await conn.OpenAsync();
            await using var cmd = new MySqlCommand("SELECT 1", conn);
            await cmd.ExecuteScalarAsync();
            return true;
        }
        catch
        {
            return false;
        }
    }

    public async Task<IReadOnlyList<DealItem>> GetDealsAsync(string origin, int limit)
    {
        const string sql = """
            SELECT deal_id, origin, destination, destination_city, country, cabin, from_price, currency, valid_until, travel_from, travel_to, theme
            FROM deals
            WHERE origin = @origin
            ORDER BY sort_order ASC, deal_id ASC
            LIMIT @limit;
            """;

        var items = new List<DealItem>();
        await using var conn = new MySqlConnection(_connectionString);
        await conn.OpenAsync();
        await using var cmd = new MySqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@origin", origin);
        cmd.Parameters.AddWithValue("@limit", limit);
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            items.Add(
                new DealItem(
                    reader.GetString("deal_id"),
                    reader.GetString("origin"),
                    reader.GetString("destination"),
                    reader.GetString("destination_city"),
                    reader.GetString("country"),
                    reader.GetString("cabin"),
                    reader.GetDecimal("from_price"),
                    reader.GetString("currency"),
                    reader.GetDateTime("valid_until").ToString("yyyy-MM-dd"),
                    reader.GetDateTime("travel_from").ToString("yyyy-MM-dd"),
                    reader.GetDateTime("travel_to").ToString("yyyy-MM-dd"),
                    reader.GetString("theme")));
        }

        return items;
    }

    public async Task<QuoteResponse> QuoteAsync(QuoteRequest request)
    {
        var routeFares = await LoadRouteFaresAsync(request.Origin, request.Destination, request.Cabin);
        var quotes = new List<QuoteItem>(request.Dates.Count * request.FlightNos.Count * 6);

        foreach (var dateText in request.Dates)
        {
            if (!DateOnly.TryParse(dateText, out var date))
            {
                continue;
            }

            foreach (var flightNo in request.FlightNos)
            {
                foreach (var fare in routeFares)
                {
                    var isAwardFamily = fare.FareFamily is "saver" or "advantage";
                    if (request.Award && !isAwardFamily)
                    {
                        continue;
                    }

                    if (!request.Award && isAwardFamily)
                    {
                        continue;
                    }

                    var price = request.Award ? fare.BasePrice : _calculator.CalculateRevenuePrice(fare.BasePrice, flightNo, date);
                    var seats = _calculator.CalculateSeatsLeft(flightNo, date, fare.FareFamily);
                    quotes.Add(
                        new QuoteItem(
                            date.ToString("yyyy-MM-dd"),
                            flightNo,
                            fare.FareFamily,
                            price,
                            request.Award ? fare.MilesRequired : null,
                            seats));
                }
            }
        }

        await InsertQuoteLogAsync(request, routeFares.Count);
        _quotesCounter.Add(1, new KeyValuePair<string, object?>("fare.award", request.Award));
        return new QuoteResponse("SGD", request.Origin, request.Destination, request.Cabin, request.Award, quotes);
    }

    public async Task<SeedResult> SeedAsync(SeedRequest request)
    {
        await using var conn = new MySqlConnection(_connectionString);
        await conn.OpenAsync();
        await using var tx = await conn.BeginTransactionAsync(IsolationLevel.ReadCommitted);

        const string upsertFare = """
            INSERT INTO route_fares(origin,destination,cabin,fare_family,base_price,miles_required,currency)
            VALUES(@origin,@destination,@cabin,@fareFamily,@basePrice,@milesRequired,@currency)
            ON DUPLICATE KEY UPDATE base_price=VALUES(base_price), miles_required=VALUES(miles_required), currency=VALUES(currency);
            """;
        const string upsertDeal = """
            INSERT INTO deals(deal_id,origin,destination,destination_city,country,cabin,from_price,currency,valid_until,travel_from,travel_to,theme,sort_order)
            VALUES(@dealId,@origin,@destination,@destinationCity,@country,@cabin,@fromPrice,@currency,@validUntil,@travelFrom,@travelTo,@theme,@sortOrder)
            ON DUPLICATE KEY UPDATE origin=VALUES(origin), destination=VALUES(destination), destination_city=VALUES(destination_city), country=VALUES(country),
                cabin=VALUES(cabin), from_price=VALUES(from_price), currency=VALUES(currency), valid_until=VALUES(valid_until), travel_from=VALUES(travel_from),
                travel_to=VALUES(travel_to), theme=VALUES(theme), sort_order=VALUES(sort_order);
            """;

        var fareCount = 0;
        foreach (var fare in request.RouteFares)
        {
            await using var cmd = new MySqlCommand(upsertFare, conn, (MySqlTransaction)tx);
            cmd.Parameters.AddWithValue("@origin", fare.Origin);
            cmd.Parameters.AddWithValue("@destination", fare.Destination);
            cmd.Parameters.AddWithValue("@cabin", fare.Cabin);
            cmd.Parameters.AddWithValue("@fareFamily", fare.FareFamily);
            cmd.Parameters.AddWithValue("@basePrice", fare.BasePrice);
            cmd.Parameters.AddWithValue("@milesRequired", fare.MilesRequired);
            cmd.Parameters.AddWithValue("@currency", fare.Currency);
            await cmd.ExecuteNonQueryAsync();
            fareCount++;
        }

        var dealsCount = 0;
        foreach (var deal in request.Deals)
        {
            await using var cmd = new MySqlCommand(upsertDeal, conn, (MySqlTransaction)tx);
            cmd.Parameters.AddWithValue("@dealId", deal.DealId);
            cmd.Parameters.AddWithValue("@origin", deal.Origin);
            cmd.Parameters.AddWithValue("@destination", deal.Destination);
            cmd.Parameters.AddWithValue("@destinationCity", deal.DestinationCity);
            cmd.Parameters.AddWithValue("@country", deal.Country);
            cmd.Parameters.AddWithValue("@cabin", deal.Cabin);
            cmd.Parameters.AddWithValue("@fromPrice", deal.FromPrice);
            cmd.Parameters.AddWithValue("@currency", deal.Currency);
            cmd.Parameters.AddWithValue("@validUntil", DateOnly.Parse(deal.ValidUntil).ToDateTime(TimeOnly.MinValue));
            cmd.Parameters.AddWithValue("@travelFrom", DateOnly.Parse(deal.TravelFrom).ToDateTime(TimeOnly.MinValue));
            cmd.Parameters.AddWithValue("@travelTo", DateOnly.Parse(deal.TravelTo).ToDateTime(TimeOnly.MinValue));
            cmd.Parameters.AddWithValue("@theme", deal.Theme);
            cmd.Parameters.AddWithValue("@sortOrder", deal.SortOrder);
            await cmd.ExecuteNonQueryAsync();
            dealsCount++;
        }

        await tx.CommitAsync();
        return new SeedResult(fareCount, dealsCount);
    }

    private async Task EnsureSchemaAsync(CancellationToken cancellationToken)
    {
        const string ddl = """
            CREATE TABLE IF NOT EXISTS route_fares (
              origin CHAR(3) NOT NULL,
              destination CHAR(3) NOT NULL,
              cabin VARCHAR(16) NOT NULL,
              fare_family VARCHAR(10) NOT NULL,
              base_price DECIMAL(10,2) NOT NULL,
              miles_required INT NULL,
              currency CHAR(3) NOT NULL DEFAULT 'SGD',
              PRIMARY KEY (origin, destination, cabin, fare_family)
            );
            CREATE TABLE IF NOT EXISTS deals (
              deal_id VARCHAR(20) PRIMARY KEY,
              origin CHAR(3) NOT NULL,
              destination CHAR(3) NOT NULL,
              destination_city VARCHAR(60) NOT NULL,
              country VARCHAR(60) NOT NULL,
              cabin VARCHAR(16) NOT NULL,
              from_price DECIMAL(10,2) NOT NULL,
              currency CHAR(3) NOT NULL DEFAULT 'SGD',
              valid_until DATE NOT NULL,
              travel_from DATE NOT NULL,
              travel_to DATE NOT NULL,
              theme VARCHAR(12) NOT NULL,
              sort_order INT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quote_log (
              id BIGINT AUTO_INCREMENT PRIMARY KEY,
              origin CHAR(3) NOT NULL,
              destination CHAR(3) NOT NULL,
              cabin VARCHAR(16) NOT NULL,
              award TINYINT(1) NOT NULL,
              dates_count INT NOT NULL,
              flights_count INT NOT NULL,
              quoted_at DATETIME(3) NOT NULL
            );
            """;
        await using var conn = new MySqlConnection(_connectionString);
        await conn.OpenAsync(cancellationToken);
        await using var cmd = new MySqlCommand(ddl, conn);
        await cmd.ExecuteNonQueryAsync(cancellationToken);
    }

    private async Task<List<RouteFareRow>> LoadRouteFaresAsync(string origin, string destination, string cabin)
    {
        const string sql = """
            SELECT origin, destination, cabin, fare_family, base_price, miles_required, currency
            FROM route_fares
            WHERE origin = @origin AND destination = @destination AND cabin = @cabin
            ORDER BY fare_family;
            """;
        var result = new List<RouteFareRow>();
        await using var conn = new MySqlConnection(_connectionString);
        await conn.OpenAsync();
        await using var cmd = new MySqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@origin", origin);
        cmd.Parameters.AddWithValue("@destination", destination);
        cmd.Parameters.AddWithValue("@cabin", cabin);
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            result.Add(
                new RouteFareRow(
                    reader.GetString("origin"),
                    reader.GetString("destination"),
                    reader.GetString("cabin"),
                    reader.GetString("fare_family"),
                    reader.GetDecimal("base_price"),
                    reader.IsDBNull("miles_required") ? null : reader.GetInt32("miles_required"),
                    reader.GetString("currency")));
        }

        return result;
    }

    private async Task InsertQuoteLogAsync(QuoteRequest request, int flightsCount)
    {
        const string sql = """
            INSERT INTO quote_log(origin,destination,cabin,award,dates_count,flights_count,quoted_at)
            VALUES(@origin,@destination,@cabin,@award,@dates,@flights,@quotedAt);
            """;
        await using var conn = new MySqlConnection(_connectionString);
        await conn.OpenAsync();
        await using var cmd = new MySqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@origin", request.Origin);
        cmd.Parameters.AddWithValue("@destination", request.Destination);
        cmd.Parameters.AddWithValue("@cabin", request.Cabin);
        cmd.Parameters.AddWithValue("@award", request.Award ? 1 : 0);
        cmd.Parameters.AddWithValue("@dates", request.Dates.Count);
        cmd.Parameters.AddWithValue("@flights", request.FlightNos.Count);
        cmd.Parameters.AddWithValue("@quotedAt", DateTime.UtcNow);
        await cmd.ExecuteNonQueryAsync();
    }

    private static string BuildConnectionString()
    {
        var host = Env("MYSQL_HOST", "mysql");
        var port = EnvInt("MYSQL_PORT", 3306);
        var database = Env("MYSQL_DATABASE", "fares");
        var user = Env("MYSQL_USER", "fares");
        var password = EnvRequired("MYSQL_PASSWORD");
        return $"Server={host};Port={port};Database={database};User ID={user};Password={password};Pooling=true;MaximumPoolSize=20;MinimumPoolSize=1;ConnectionTimeout=3;DefaultCommandTimeout=3;";
    }

    private static string Env(string key, string fallback)
    {
        var value = Environment.GetEnvironmentVariable(key);
        return string.IsNullOrWhiteSpace(value) ? fallback : value;
    }

    private static string EnvRequired(string key)
    {
        var value = Environment.GetEnvironmentVariable(key);
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new InvalidOperationException($"{key} must be set");
        }

        return value;
    }

    private static int EnvInt(string key, int fallback)
    {
        var value = Environment.GetEnvironmentVariable(key);
        return int.TryParse(value, out var parsed) ? parsed : fallback;
    }

    private sealed record RouteFareRow(
        string Origin,
        string Destination,
        string Cabin,
        string FareFamily,
        decimal BasePrice,
        int? MilesRequired,
        string Currency);
}

public sealed class SchemaInitService : BackgroundService
{
    private readonly FareRepository _repo;

    public SchemaInitService(FareRepository repo)
    {
        _repo = repo;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken) => _repo.InitializeUntilReadyAsync(stoppingToken);
}

