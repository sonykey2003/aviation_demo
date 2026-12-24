local chaos = require("straits.chaos")
local cfg = require("straits.config")
local cjson = require("cjson.safe")

local M = {}

local function now_iso()
  return os.date("!%Y-%m-%dT%H:%M:%SZ")
end

local function trace_id()
  return chaos.current_trace_id() or ""
end

function M.respond()
  return kong.response.exit(200, {
    service = "gateway",
    version = cfg.service_version,
    status = "ok",
    environment = cfg.deployment_environment,
    activeFaults = chaos.active_fault_ids(),
    time = now_iso()
  }, {
    ["X-Service-Name"] = "gateway",
    ["X-Trace-Id"] = trace_id()
  })
end

function M.not_found()
  local id = trace_id()
  return kong.response.exit(404, {
    error = {
      code = "NOT_FOUND",
      message = "Route not found",
      status = 404,
      traceId = id,
      service = "gateway",
      chaos = cjson.null,
      details = cjson.null
    }
  }, {
    ["X-Service-Name"] = "gateway",
    ["X-Trace-Id"] = id
  })
end

return M
