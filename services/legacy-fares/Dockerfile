FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY LegacyFares.sln .
COPY Directory.Build.props .
COPY src/LegacyFares/LegacyFares.csproj src/LegacyFares/
COPY tests/LegacyFares.Tests/LegacyFares.Tests.csproj tests/LegacyFares.Tests/
RUN dotnet restore src/LegacyFares/LegacyFares.csproj
COPY src ./src
COPY tests ./tests
RUN dotnet publish src/LegacyFares/LegacyFares.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=build /out ./

ENV OTEL_SERVICE_NAME=legacy-fares \
    SERVICE_VERSION=3.1.7 \
    SERVICE_TEAM=revenue-management \
    BUSINESS_UNIT=commercial \
    DEPLOYMENT_ENVIRONMENT=non-prod \
    PORT=8085

EXPOSE 8085
ENTRYPOINT ["dotnet", "LegacyFares.dll"]

