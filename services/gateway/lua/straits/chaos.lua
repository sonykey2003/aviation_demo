local cjson = require("cjson.safe")
local http = require("resty.http")
local str = require("resty.string")
local cfg = require("straits.config")

local M = {}

local CACHE = {
  fetched_at = 0,
  last_ok = 0,
  faults = {}
}

local REFRESH_SECONDS = 5
local STALE_SECONDS = 15
local EXCLUDED_ROUTES = {
  chaos = true,
  ["gateway-health"] = true,
  ["not-found"] = true
}

local function now_s()
  return ngx.now()
end

local function parse_traceparent(traceparent)
  if type(traceparent) ~= "string" then
    return nil
  end
  local trace_id = traceparent:match("^%x%x%-([0-9a-fA-F]+)%-[0-9a-fA-F]+%-%x%x$")
  if trace_id and #trace_id == 32 then
    return string.lower(trace_id)
  end
  return nil
end

local function current_trace_id()
  local incoming = parse_traceparent(kong.request.get_header("traceparent"))
  if incoming then
    return incoming
  end
  local ok, span = pcall(kong.tracing.active_span)
  if ok and span and span.trace_id then
    local span_trace = span.trace_id
    if type(span_trace) == "string" and #span_trace == 16 then
      return str.to_hex(span_trace)
    end
    if type(span_trace) == "string" and #span_trace == 32 then
      return string.lower(span_trace)
    end
  end
  return nil
end

local function current_span_id()
  local ok, span = pcall(kong.tracing.active_span)
  if ok and span and span.span_id then
    local span_id = span.span_id
    if type(span_id) == "string" and #span_id == 8 then
      return str.to_hex(span_id)
    end
    if type(span_id) == "string" and #span_id == 16 then
      return string.lower(span_id)
    end
  end
  local traceparent = kong.request.get_header("traceparent")
  if type(traceparent) == "string" then
    local id = traceparent:match("^%x%x%-%x+%-([0-9a-fA-F]+)%-%x%x$")
    if id and #id == 16 then
      return string.lower(id)
    end
  end
  return ""
end

local function mark_span(scenario, fault_key, params)
  local ok, span = pcall(kong.tracing.active_span)
  if not ok or not span then
    return
  end
  pcall(function() span:set_attribute("chaos.scenario", scenario) end)
  pcall(function() span:set_attribute("chaos.injected", true) end)
  pcall(function() span:set_attribute("chaos.fault", fault_key) end)
  if type(params) == "table" then
    for key, value in pairs(params) do
      local normalized = tostring(key):gsub("([A-Z])", "_%1"):gsub("[^%w_]", "_"):lower()
      if type(value) == "number" or type(value) == "string" or type(value) == "boolean" then
        pcall(function() span:set_attribute("chaos.param." .. normalized, value) end)
      end
    end
  end
end

local function fetch_flags_if_needed()
  local now = now_s()
  if now - CACHE.fetched_at < REFRESH_SECONDS then
    return
  end
  CACHE.fetched_at = now

  local httpc = http.new()
  httpc:set_timeout(500)
  local res, err = httpc:request_uri(cfg.chaos_control_url .. "/api/chaos/flags/gateway", {
    method = "GET",
    headers = {
      accept = "application/json"
    }
  })

  if not res or res.status ~= 200 then
    if now - CACHE.last_ok > STALE_SECONDS then
      CACHE.faults = {}
    end
    if err then
      kong.log.warn("gateway chaos flag fetch failed: ", err)
    end
    return
  end

  local decoded = cjson.decode(res.body or "")
  if type(decoded) ~= "table" or type(decoded.faults) ~= "table" then
    return
  end
  CACHE.faults = decoded.faults
  CACHE.last_ok = now
end

local function route_matches(target_routes, route_name)
  if type(target_routes) ~= "table" then
    return false
  end
  for _, value in ipairs(target_routes) do
    if value == route_name then
      return true
    end
  end
  return false
end

local function active_fault(flag_key)
  fetch_flags_if_needed()
  local fault = CACHE.faults[flag_key]
  if type(fault) ~= "table" or fault.enabled ~= true then
    return nil
  end
  return fault
end

function M.active_fault_ids()
  fetch_flags_if_needed()
  local ids = {}
  for _, fault in pairs(CACHE.faults) do
    if type(fault) == "table" and fault.enabled == true and type(fault.scenario) == "string" then
      table.insert(ids, fault.scenario)
    end
  end
  table.sort(ids)
  return ids
end

local function gateway_error(status, code, message, trace_id, chaos_scenario)
  return {
    error = {
      code = code,
      message = message,
      status = status,
      traceId = trace_id or "",
      service = "gateway",
      chaos = chaos_scenario or cjson.null,
      details = cjson.null
    }
  }
end

function M.access()
  local route = kong.router.get_route()
  local route_name = route and route.name or ""
  kong.ctx.shared.route_name = route_name
  kong.ctx.shared.req_start_ms = math.floor(now_s() * 1000)
  kong.ctx.shared.trace_id = current_trace_id()

  if EXCLUDED_ROUTES[route_name] then
    return
  end

  if kong.request.get_method() == "OPTIONS" then
    return
  end

  local fault = active_fault("latencyErrors")
  if not fault or not route_matches(fault.params and fault.params.routes, route_name) then
    return
  end

  local params = fault.params or {}
  local scenario = fault.scenario or "gateway-latency-errors"
  local latency_probability = tonumber(params.latencyProbability or 0) or 0
  local latency_ms = tonumber(params.latencyMs or 0) or 0
  local error_rate = tonumber(params.errorRate or 0) or 0
  local status_code = tonumber(params.statusCode or 503) or 503

  if latency_ms > 0 and math.random() <= latency_probability then
    mark_span(scenario, "latencyErrors", params)
    ngx.sleep(latency_ms / 1000)
    kong.ctx.shared.injected_scenario = scenario
  end

  if math.random() <= error_rate then
    mark_span(scenario, "latencyErrors", params)
    kong.ctx.shared.injected_scenario = scenario
    return kong.response.exit(status_code, gateway_error(status_code, "CHAOS_INJECTED_ERROR", "Gateway chaos fault injected", kong.ctx.shared.trace_id, scenario), {
      ["X-Chaos-Scenario"] = scenario,
      ["X-Service-Name"] = "gateway"
    })
  end
end

function M.header_filter()
  local status = kong.response.get_status()
  if not kong.response.get_header("X-Trace-Id") and kong.ctx.shared.trace_id then
    kong.response.set_header("X-Trace-Id", kong.ctx.shared.trace_id)
  end
  if not kong.response.get_header("Server-Timing") and kong.ctx.shared.trace_id then
    kong.response.set_header(
      "Server-Timing",
      string.format('traceparent;desc="00-%s-%s-01"', kong.ctx.shared.trace_id, current_span_id())
    )
  end
  if kong.ctx.shared.injected_scenario then
    kong.response.set_header("X-Chaos-Scenario", kong.ctx.shared.injected_scenario)
  end
  if not kong.response.get_header("X-Service-Name") and status >= 400 then
    kong.response.set_header("X-Service-Name", "gateway")
  end
  local source = kong.response.get_source()
  if source == "error" and (status == 502 or status == 503 or status == 504) then
    kong.ctx.shared.rewrite_gateway_error = true
    kong.response.clear_header("Content-Length")
    kong.response.set_header("Content-Type", "application/json; charset=utf-8")
  end
end

local function upstream_from_route(route_name)
  if route_name == "flights" or route_name == "bookings" then
    return "booking-svc"
  end
  if route_name == "fares" then
    return "legacy-fares"
  end
  if route_name == "loyalty" then
    return "loyalty-svc"
  end
  if route_name == "checkin" then
    return "checkin-svc"
  end
  if route_name == "assistant" then
    return "assistant-svc"
  end
  if route_name == "chaos" then
    return "chaos-control"
  end
  return "unknown"
end

function M.body_filter()
  if not kong.ctx.shared.rewrite_gateway_error then
    return
  end

  local eof = ngx.arg[2]
  ngx.arg[1] = nil
  if not eof then
    return
  end

  local status = kong.response.get_status()
  local trace_id = kong.ctx.shared.trace_id or kong.response.get_header("X-Trace-Id") or ""
  local route_name = kong.ctx.shared.route_name or ""
  local code = "UPSTREAM_ERROR"
  if status == 503 then
    code = "SERVICE_UNAVAILABLE"
  elseif status == 504 then
    code = "UPSTREAM_TIMEOUT"
  end

  ngx.arg[1] = cjson.encode({
    error = {
      code = code,
      message = "Upstream request failed",
      status = status,
      traceId = trace_id,
      service = "gateway",
      chaos = cjson.null,
      details = { upstream = upstream_from_route(route_name) }
    }
  })
end

function M.log()
  local status = kong.response.get_status()
  if status < 500 then
    return
  end

  local route_name = kong.ctx.shared.route_name or ""
  if EXCLUDED_ROUTES[route_name] then
    return
  end

  local trace_id = kong.response.get_header("X-Trace-Id") or kong.ctx.shared.trace_id
  local scenario = kong.ctx.shared.injected_scenario or kong.response.get_header("X-Chaos-Scenario")
  local service = kong.response.get_header("X-Service-Name") or "gateway"
  local started_at = tonumber(kong.ctx.shared.req_start_ms or 0) or 0
  local latency_ms = started_at > 0 and math.floor(now_s() * 1000) - started_at or nil
  local payload = {
    time = os.date("!%Y-%m-%dT%H:%M:%SZ"),
    method = kong.request.get_method(),
    path = kong.request.get_path(),
    route = route_name ~= "" and route_name or nil,
    status = status,
    traceId = trace_id,
    service = service,
    latencyMs = latency_ms,
    chaosScenario = scenario,
    source = "gateway"
  }

  local endpoint = cfg.chaos_control_url .. "/api/chaos/errors"
  local body = cjson.encode(payload)
  ngx.timer.at(0, function(_, encoded)
    local httpc = http.new()
    httpc:set_timeout(500)
    local ok, err = httpc:request_uri(endpoint, {
      method = "POST",
      body = encoded,
      headers = {
        ["content-type"] = "application/json",
        accept = "application/json"
      }
    })
    if not ok and err then
      kong.log.debug("failed to push chaos error event: ", err)
    end
  end, body)
end

M.current_trace_id = current_trace_id

return M
