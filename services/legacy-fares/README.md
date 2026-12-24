# legacy-fares

Publish a Linux ARM64 VM artifact:

```bash
dotnet publish services/legacy-fares/src/LegacyFares/LegacyFares.csproj -c Release -r linux-arm64 --self-contained true -o out/legacy-fares-linux-arm64
```

The output directory must contain the `LegacyFares` executable at archive root when packaged.

