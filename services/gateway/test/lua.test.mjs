import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import luaparse from "luaparse";

const root = new URL("..", import.meta.url).pathname;

function parseLua(filePath) {
  const content = readFileSync(filePath, "utf8");
  const ast = luaparse.parse(content, { luaVersion: "5.1" });
  return { content, ast };
}

test("chaos.lua parses and exports expected functions", () => {
  const file = join(root, "lua", "straits", "chaos.lua");
  const { content, ast } = parseLua(file);
  assert.ok(ast.body.length > 0);
  assert.match(content, /function M\.access\(\)/);
  assert.match(content, /function M\.header_filter\(\)/);
  assert.match(content, /function M\.body_filter\(\)/);
  assert.match(content, /function M\.log\(\)/);
  assert.match(content, /function M\.active_fault_ids\(\)/);
  assert.equal(content.includes("gateway-internal-block"), false);
});

test("health.lua parses and exports expected functions", () => {
  const file = join(root, "lua", "straits", "health.lua");
  const { content, ast } = parseLua(file);
  assert.ok(ast.body.length > 0);
  assert.match(content, /function M\.respond\(\)/);
  assert.match(content, /function M\.not_found\(\)/);
});
