import { serviceTopology } from "../config";
import { K8sClient } from "../k8s/client";
import { DockerClient } from "../docker/client";

export type CandidatePod = {
  namespace: string;
  service: string;
  name: string;
  phase: string;
  startedAt: string | null;
  restarts: number;
  containerId?: string;
};

const NEVER_TARGET = new Set(["legacy-fares", "boarding-pass-lambda"]);

function randomPick<T>(items: T[], random: () => number): T | null {
  if (items.length === 0) {
    return null;
  }
  const index = Math.floor(random() * items.length);
  return items[index] ?? null;
}

export async function discoverSimulatedPods(targetNamespaces: string[], exceptions: string[]): Promise<CandidatePod[]> {
  const blocked = new Set(exceptions);
  return serviceTopology
    .filter((service) => targetNamespaces.includes(service.namespace))
    .filter((service) => !blocked.has(service.service))
    .filter((service) => !NEVER_TARGET.has(service.service))
    .map((service) => ({
      namespace: service.namespace,
      service: service.service,
      name: `${service.service}-sim`,
      phase: "Running",
      startedAt: null,
      restarts: 0
    }));
}

export async function discoverK8sPods(
  client: K8sClient,
  targetNamespaces: string[],
  exceptions: string[]
): Promise<CandidatePod[]> {
  const pods: CandidatePod[] = [];
  const blocked = new Set(exceptions);
  for (const namespace of targetNamespaces) {
    const items = await client.listPods(namespace, "app.kubernetes.io/part-of=straits-air");
    for (const item of items) {
      const metadata = (item.metadata ?? {}) as Record<string, unknown>;
      const labels = (metadata.labels ?? {}) as Record<string, string>;
      const status = (item.status ?? {}) as Record<string, unknown>;
      const service = labels["app.kubernetes.io/name"];
      if (!service || blocked.has(service) || NEVER_TARGET.has(service)) {
        continue;
      }
      if (status.phase !== "Running" || metadata.deletionTimestamp) {
        continue;
      }
      const containerStatuses = (status.containerStatuses ?? []) as Array<Record<string, unknown>>;
      pods.push({
        namespace,
        service,
        name: String(metadata.name ?? `${service}-unknown`),
        phase: String(status.phase ?? "Unknown"),
        startedAt: typeof status.startTime === "string" ? status.startTime : null,
        restarts: containerStatuses.reduce((total, entry) => total + Number(entry.restartCount ?? 0), 0)
      });
    }
  }
  return pods;
}

export async function discoverDockerPods(
  client: DockerClient,
  projectName: string,
  targetNamespaces: string[],
  exceptions: string[]
): Promise<CandidatePod[]> {
  const containers = await client.listContainers(projectName);
  const blocked = new Set(exceptions);
  const pods: CandidatePod[] = [];
  for (const container of containers) {
    const c = container as Record<string, unknown>;
    const labels = (c.Labels ?? {}) as Record<string, string>;
    const namespace = labels["straits.air/namespace"];
    const service = labels["straits.air/service"];
    if (!namespace || !service) {
      continue;
    }
    if (!targetNamespaces.includes(namespace) || blocked.has(service) || NEVER_TARGET.has(service)) {
      continue;
    }
    pods.push({
      namespace,
      service,
      name: String(((c.Names as string[] | undefined)?.[0] ?? service)).replace(/^\//, ""),
      phase: "Running",
      startedAt: null,
      restarts: 0,
      containerId: String(c.Id ?? "")
    });
  }
  return pods;
}

export function selectTarget(
  pods: CandidatePod[],
  grouping: "app" | "stack" | "cluster",
  random: () => number
): CandidatePod | null {
  if (pods.length === 0) {
    return null;
  }
  if (grouping === "cluster") {
    return randomPick(pods, random);
  }
  if (grouping === "stack") {
    const namespaces = [...new Set(pods.map((pod) => pod.namespace))];
    const namespace = randomPick(namespaces, random);
    if (!namespace) {
      return null;
    }
    return randomPick(
      pods.filter((pod) => pod.namespace === namespace),
      random
    );
  }
  const services = [...new Set(pods.map((pod) => pod.service))];
  const service = randomPick(services, random);
  if (!service) {
    return null;
  }
  return randomPick(
    pods.filter((pod) => pod.service === service),
    random
  );
}
