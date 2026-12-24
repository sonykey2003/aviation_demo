import { CandidatePod } from "./targets";
import { K8sClient } from "../k8s/client";
import { DockerClient } from "../docker/client";

export async function terminateTarget(
  mode: "k8s-delete" | "docker-kill" | "simulated",
  target: CandidatePod,
  dryRun: boolean,
  clients: { k8s?: K8sClient; docker?: DockerClient }
): Promise<{ mode: "k8s-delete" | "docker-kill" | "simulated" | "dry-run"; result: "terminated" | "would-terminate" | "simulated" | "failed"; reason: string }> {
  if (dryRun) {
    return { mode: "dry-run", result: "would-terminate", reason: "leashed mode dry-run" };
  }
  try {
    if (mode === "k8s-delete" && clients.k8s) {
      await clients.k8s.deletePod(target.namespace, target.name, 0);
      return { mode, result: "terminated", reason: "pod deleted" };
    }
    if (mode === "docker-kill" && clients.docker && target.containerId) {
      await clients.docker.kill(target.containerId);
      const startBy = Date.now() + 10_000;
      while (Date.now() < startBy) {
        const info = await clients.docker.inspect(target.containerId);
        const state = (info.State ?? {}) as Record<string, unknown>;
        if (state.Running === false) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await clients.docker.start(target.containerId);
      return { mode, result: "terminated", reason: "container killed and restarted" };
    }
    return { mode: "simulated", result: "simulated", reason: "simulation mode" };
  } catch (error) {
    return {
      mode,
      result: "failed",
      reason: error instanceof Error ? error.message : "termination failed"
    };
  }
}
