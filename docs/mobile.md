# Mobile app notes

The mobile app is an Expo (React Native + TypeScript) codebase for iOS and Android that calls the same gateway API as web.

## Run in Expo Go

```bash
cd apps/mobile
npm install
npm start
```

By default, API URL resolves per platform:

- iOS simulator: `http://localhost:8080/api`
- Android emulator: `http://10.0.2.2:8080/api`

On physical devices, use Settings in the app to set `http://<LAN-IP>:8080/api`.

## Telemetry

- mobile mini tracer exports OTLP/JSON to `.../otlp/v1/traces`
- each API request gets `traceparent`
- screen spans are emitted as `screen.view`

## Optional Splunk RN agent

A native Splunk RN agent can be added later with an Expo development build; this repo keeps the default Expo Go path lightweight for demos.

