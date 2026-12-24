import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import YAML from "yaml";

const root = new URL("..", import.meta.url).pathname;
const outDir = join(root, "test", "out");
const outYaml = join(outDir, "kong.yml");
const outLua = join(outDir, "config.lua");

test("render.sh renders kong template and lua config", () => {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const env = {
    ...process.env,
    UPSTREAM_BOOKING_URL: "http://booking-svc:8081",
    UPSTREAM_FARES_URL: "http://legacy-fares:8085",
    UPSTREAM_LOYALTY_URL: "http://loyalty-svc:8082",
    UPSTREAM_CHECKIN_URL: "http://checkin-svc:8083",
    UPSTREAM_ASSISTANT_URL: "http://assistant-svc:8084",
    UPSTREAM_CHAOS_URL: "http://chaos-control:8090",
    CHAOS_CONTROL_URL: "http://chaos-control:8090",
    OTEL_TRACES_ENDPOINT: "http://otel-agent:4318/v1/traces",
    SERVICE_VERSION: "3.9.5-straits.1",
    DEPLOYMENT_ENVIRONMENT: "non-prod"
  };
  const result = spawnSync("sh", ["./render.sh", outYaml, outLua], {
    cwd: root,
    env,
    encoding: "utf8"
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const rendered = readFileSync(outYaml, "utf8");
  assert.equal(/\$\{[A-Z0-9_]+\}/.test(rendered), false);
  const parsed = YAML.parse(rendered);

  const routeNames = parsed.services.flatMap((service) =>
    (service.routes || []).map((route) => route.name)
  );
  assert.deepEqual(
    routeNames.filter((name) =>
      ["flights", "bookings", "fares", "loyalty", "checkin", "assistant", "chaos", "gateway-health"].includes(
        name
      )
    ).sort(),
    ["assistant", "bookings", "chaos", "checkin", "fares", "flights", "gateway-health", "loyalty"].sort()
  );

  const corsPlugin = parsed.plugins.find((plugin) => plugin.name === "cors");
  assert.ok(corsPlugin);
  assert.deepEqual(corsPlugin.config.methods, ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
  const postFunctionPlugin = parsed.plugins.find((plugin) => plugin.name === "post-function");
  assert.ok(postFunctionPlugin);
  assert.equal(Array.isArray(postFunctionPlugin.config.access), true);
  assert.equal(Array.isArray(postFunctionPlugin.config.body_filter), true);
  assert.equal(parsed.plugins.some((plugin) => plugin.name === "pre-function"), false);

  const luaConfig = readFileSync(outLua, "utf8");
  assert.match(luaConfig, /chaos_control_url = "http:\/\/chaos-control:8090"/);
});
