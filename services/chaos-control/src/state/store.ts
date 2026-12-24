import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { GROUPS, SCENARIOS } from "../catalog";
import { PRESETS } from "../presets";
import { config } from "../config";
import { defaultsForScenario } from "../validation";
import { PersistedState, ScenarioState, MonkeyConfig, MonkeyRuntime, Preset } from "../types";

const defaultMonkeyConfig: MonkeyConfig = {
  enabled: false,
  leashed: true,
  schedule: {
    startHour: 9,
    endHour: 17,
    timezone: "Asia/Singapore",
    weekdaysOnly: true
  },
  meanTimeBetweenKillsMinutes: 10,
  minTimeBetweenKillsMinutes: 3,
  grouping: "app",
  targetNamespaces: ["core", "ai"],
  exceptions: ["chaos-control", "gateway", "web", "mssql", "mysql", "redpanda"]
};

function nowIso(): string {
  return new Date().toISOString();
}

function createDefaultState(): PersistedState {
  const updatedAt = nowIso();
  return {
    revision: 1,
    updatedAt,
    scenarios: Object.fromEntries(
      SCENARIOS.map((scenario) => [
        scenario.id,
        {
          enabled: false,
          values: defaultsForScenario(scenario),
          activeSince: null,
          updatedAt,
          updatedBy: "system"
        }
      ])
    ),
    monkey: { config: structuredClone(defaultMonkeyConfig), lastKillAt: null },
    terminations: []
  };
}

export class ChaosStore {
  private state: PersistedState = createDefaultState();

  public async init(): Promise<void> {
    this.state = await this.load();
  }

  public snapshot(): PersistedState {
    return structuredClone(this.state);
  }

  public stateView(runtime: MonkeyRuntime, mode: "compose" | "k8s", awsMode: "local" | "aws"): Record<string, unknown> {
    return {
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      mode,
      awsMode,
      environment: config.deploymentEnvironment,
      groups: GROUPS,
      scenarios: SCENARIOS.map((scenario) => {
        const persisted = this.state.scenarios[scenario.id];
        return {
          id: scenario.id,
          group: scenario.group,
          title: scenario.title,
          description: scenario.description,
          targetServices: scenario.targetServices,
          flagKey: scenario.flagKey,
          runtimeNote: scenario.runtimeNote,
          params: scenario.params,
          lookFor: scenario.lookFor,
          expectedAlert: scenario.expectedAlert,
          enabled: persisted.enabled,
          values: persisted.values,
          activeSince: persisted.activeSince,
          updatedAt: persisted.updatedAt,
          updatedBy: persisted.updatedBy
        } satisfies ScenarioState;
      }),
      presets: PRESETS,
      monkey: {
        config: this.state.monkey.config,
        runtime
      },
      observability: {
        traceUrlTemplate: config.observability.traceUrlTemplate,
        logsUrlTemplate: config.observability.logsUrlTemplate,
        serviceMapUrl: config.observability.serviceMapUrl,
        infraUrl: config.observability.infraUrl,
        rumUrl: config.observability.rumUrl,
        aiUrl: config.observability.aiUrl
      }
    };
  }

  public presets(): Preset[] {
    return PRESETS;
  }

  public async updateScenario(
    scenarioId: string,
    update: { enabled?: boolean; values?: Record<string, unknown> },
    updatedBy: string
  ): Promise<PersistedState> {
    const current = this.state.scenarios[scenarioId];
    if (!current) {
      throw new Error("SCENARIO_NOT_FOUND");
    }

    const enabled = update.enabled ?? current.enabled;
    const becameActive = enabled && !current.enabled;
    this.state.scenarios[scenarioId] = {
      enabled,
      values: update.values ?? current.values,
      activeSince: enabled ? (becameActive ? nowIso() : current.activeSince) : null,
      updatedAt: nowIso(),
      updatedBy
    };
    await this.bumpAndPersist();
    return this.snapshot();
  }

  public async resetAll(updatedBy: string): Promise<PersistedState> {
    const resetAt = nowIso();
    for (const scenario of SCENARIOS) {
      this.state.scenarios[scenario.id] = {
        enabled: false,
        values: defaultsForScenario(scenario),
        activeSince: null,
        updatedAt: resetAt,
        updatedBy
      };
    }
    this.state.monkey.config.enabled = false;
    await this.bumpAndPersist();
    return this.snapshot();
  }

  public async applyPreset(preset: Preset, updatedBy: string): Promise<PersistedState> {
    await this.resetAll(updatedBy);
    for (const item of preset.scenarios) {
      const current = this.state.scenarios[item.id];
      if (!current) {
        continue;
      }
      this.state.scenarios[item.id] = {
        enabled: true,
        values: { ...current.values, ...item.params },
        activeSince: nowIso(),
        updatedAt: nowIso(),
        updatedBy
      };
    }
    await this.bumpAndPersist();
    return this.snapshot();
  }

  public async setMonkeyConfig(configValue: MonkeyConfig): Promise<PersistedState> {
    this.state.monkey.config = structuredClone(configValue);
    await this.bumpAndPersist();
    return this.snapshot();
  }

  public async setMonkeyLastKillAt(value: string | null): Promise<void> {
    this.state.monkey.lastKillAt = value;
    await this.bumpAndPersist();
  }

  public async addTermination(record: PersistedState["terminations"][number]): Promise<void> {
    this.state.terminations.unshift(record);
    if (this.state.terminations.length > 200) {
      this.state.terminations.length = 200;
    }
    await this.bumpAndPersist();
  }

  private async bumpAndPersist(): Promise<void> {
    this.state.revision += 1;
    this.state.updatedAt = nowIso();
    await this.persist();
  }

  private async load(): Promise<PersistedState> {
    try {
      const raw = await readFile(config.chaosStateFile, "utf8");
      const parsed = JSON.parse(raw) as PersistedState;
      if (
        typeof parsed !== "object" ||
        typeof parsed.revision !== "number" ||
        !parsed.scenarios ||
        !parsed.monkey
      ) {
        return createDefaultState();
      }
      return parsed;
    } catch {
      return createDefaultState();
    }
  }

  private async persist(): Promise<void> {
    const parent = dirname(config.chaosStateFile);
    await mkdir(parent, { recursive: true });
    const temp = `${config.chaosStateFile}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const payload = JSON.stringify(this.state, null, 2);
    await writeFile(temp, payload, "utf8");
    await rename(temp, config.chaosStateFile);
  }
}

export { defaultMonkeyConfig };
