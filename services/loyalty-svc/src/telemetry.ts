import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { NodeSDK } from "@opentelemetry/sdk-node";

function composeResourceAttributes(): string {
  const serviceVersion = process.env.SERVICE_VERSION ?? "2.3.0";
  const environment = process.env.DEPLOYMENT_ENVIRONMENT ?? "non-prod";
  const team = process.env.SERVICE_TEAM ?? "loyalty-platform";
  const businessUnit = process.env.BUSINESS_UNIT ?? "loyalty";
  const extra = process.env.OTEL_RESOURCE_ATTRIBUTES_EXTRA;
  return `service.version=${serviceVersion},deployment.environment=${environment},team=${team},business.unit=${businessUnit},service.namespace=straits-air${extra ? `,${extra}` : ""}`;
}

if (!process.env.OTEL_RESOURCE_ATTRIBUTES) {
  process.env.OTEL_RESOURCE_ATTRIBUTES = composeResourceAttributes();
}

const sdk = new NodeSDK({
  instrumentations: [
    getNodeAutoInstrumentations({
      "@opentelemetry/instrumentation-fs": { enabled: false },
      "@opentelemetry/instrumentation-http": {
        ignoreIncomingRequestHook: (req: { url?: string }) => req.url === "/healthz"
      }
    })
  ]
});

void Promise.resolve(sdk.start()).catch(() => undefined);

let shuttingDown = false;

export async function shutdownTelemetry(): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  try {
    await sdk.shutdown();
  } catch {
    // ignore shutdown failures
  }
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    void shutdownTelemetry().finally(() => process.exit(0));
  });
}
