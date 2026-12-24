#!/usr/bin/env python3
from __future__ import annotations

import pathlib
import re
import sys
from typing import Any

import yaml


ROOT = pathlib.Path(__file__).resolve().parents[2]
UNESCAPED_INTERP = re.compile(r"(?<!\$)\$\{([A-Z0-9_]+)\}")


def load_yaml(path: pathlib.Path) -> Any:
    with path.open("r", encoding="utf-8") as f:
        docs = [d for d in yaml.safe_load_all(f) if d is not None]
    if not docs:
        return None
    return docs[0] if len(docs) == 1 else docs


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)


def env_keys_from_example(path: pathlib.Path) -> set[str]:
    keys: set[str] = set()
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key = line.split("=", 1)[0].strip()
        if key:
            keys.add(key)
    return keys


def validate_collector_file(path: pathlib.Path) -> None:
    doc = load_yaml(path)
    assert_true(isinstance(doc, dict), f"{path}: expected one YAML document")
    sections = {name: set((doc.get(name) or {}).keys()) for name in ("receivers", "processors", "exporters")}
    pipelines = ((doc.get("service") or {}).get("pipelines") or {})
    for pipeline_name, pipeline in pipelines.items():
        for section in ("receivers", "processors", "exporters"):
            refs = pipeline.get(section) or []
            defined = sections[section]
            for ref in refs:
                assert_true(ref in defined, f"{path}: pipeline {pipeline_name} references missing {section[:-1]} '{ref}'")


def main() -> int:
    compose = load_yaml(ROOT / "docker-compose.yml")
    services = compose.get("services", {})
    env_example_keys = env_keys_from_example(ROOT / ".env.example")

    required = {
        "web",
        "gateway",
        "booking-svc",
        "legacy-fares",
        "loyalty-svc",
        "checkin-svc",
        "notify-worker",
        "boarding-pass-runner",
        "chaos-control",
        "assistant-svc",
        "litellm",
        "mock-llm",
        "seed",
        "mssql",
        "mysql",
        "redpanda",
        "otel-agent",
        "otel-gateway",
        "aws-local",
    }
    missing = required - set(services.keys())
    assert_true(not missing, f"Missing compose services: {sorted(missing)}")

    app_services = [
        "web",
        "gateway",
        "booking-svc",
        "legacy-fares",
        "loyalty-svc",
        "checkin-svc",
        "notify-worker",
        "boarding-pass-runner",
        "chaos-control",
        "assistant-svc",
        "litellm",
        "mock-llm",
    ]

    build_required = {
        "web",
        "gateway",
        "booking-svc",
        "legacy-fares",
        "loyalty-svc",
        "checkin-svc",
        "notify-worker",
        "boarding-pass-runner",
        "chaos-control",
        "assistant-svc",
        "litellm",
        "mock-llm",
        "seed",
    }
    for name in build_required:
        assert_true("build" in services[name], f"{name}: missing build section")

    published_ports = {8080, 8000, 8090, 4317, 4318}
    seen_ports: set[int] = set()
    for svc in services.values():
        for port in svc.get("ports", []) or []:
            p = str(port).split(":")[0]
            if p.isdigit():
                seen_ports.add(int(p))
    for p in published_ports:
        assert_true(p in seen_ports, f"Expected published port {p} in compose")

    for name in app_services:
        svc = services[name]
        labels = svc.get("labels", {}) or {}
        assert_true("straits.air/service" in labels, f"{name}: missing straits.air/service label")
        assert_true("straits.air/namespace" in labels, f"{name}: missing straits.air/namespace label")
        assert_true("healthcheck" in svc, f"{name}: missing healthcheck")

        image = str(svc.get("image", ""))
        assert_true(":" in image, f"{name}: image tag is required")
        if name != "mssql":
            assert_true(not image.endswith(":latest"), f"{name}: image must not use :latest")

        tests = svc.get("healthcheck", {}).get("test")
        test_cmd = " ".join(tests) if isinstance(tests, list) else str(tests or "")
        for var in UNESCAPED_INTERP.findall(test_cmd):
            assert_true(var in env_example_keys, f"{name}: healthcheck references undefined compose var '{var}'")

    common_otel = {
        "OTEL_EXPORTER_OTLP_ENDPOINT",
        "OTEL_EXPORTER_OTLP_PROTOCOL",
        "OTEL_TRACES_EXPORTER",
        "OTEL_METRICS_EXPORTER",
        "OTEL_LOGS_EXPORTER",
        "OTEL_PROPAGATORS",
        "OTEL_TRACES_SAMPLER",
        "OTEL_METRIC_EXPORT_INTERVAL",
    }
    required_env_by_service = {
        "chaos-control": common_otel | {"CHAOS_PIN", "INTERNAL_ADMIN_TOKEN"},
        "booking-svc": common_otel | {"MSSQL_PASSWORD", "INTERNAL_ADMIN_TOKEN"},
        "legacy-fares": common_otel | {"MYSQL_PASSWORD", "INTERNAL_ADMIN_TOKEN"},
        "loyalty-svc": common_otel | {"MYSQL_PASSWORD", "AUTH_TOKEN_SECRET", "INTERNAL_ADMIN_TOKEN"},
        "checkin-svc": common_otel | {"INTERNAL_ADMIN_TOKEN"},
        "notify-worker": common_otel | {"INTERNAL_ADMIN_TOKEN"},
        "boarding-pass-runner": common_otel | {"INTERNAL_ADMIN_TOKEN"},
        "assistant-svc": common_otel | {"INTERNAL_ADMIN_TOKEN"},
        "mock-llm": common_otel | {"INTERNAL_ADMIN_TOKEN"},
    }
    for service_name, required_env in required_env_by_service.items():
        env = services[service_name].get("environment", {}) or {}
        missing_env = sorted(required_env - set(env.keys()))
        assert_true(not missing_env, f"{service_name}: missing required env vars {missing_env}")

    for path in (ROOT / "deploy").rglob("*.y*ml"):
        if "/helm/" in path.as_posix():
            continue
        load_yaml(path)

    collector_files = [
        ROOT / "deploy/otel/agent-compose.yaml",
        ROOT / "deploy/otel/gateway-compose.yaml",
        ROOT / "deploy/otel/gateway-compose-debug.yaml",
        ROOT / "deploy/otel/agent-vm.yaml",
        ROOT / "deploy/helm/straits-air/files/otel/agent.yaml",
        ROOT / "deploy/helm/straits-air/files/otel/gateway.yaml",
        ROOT / "deploy/helm/straits-air/files/otel/gateway-debug.yaml",
    ]
    for collector_file in collector_files:
        validate_collector_file(collector_file)

    outputs_tf = (ROOT / "deploy/terraform/aws/outputs.tf").read_text(encoding="utf-8")
    assert_true('value = "https://${aws_eip.k3s.public_ip}"' in outputs_tf, "outputs.tf: web_url must use https to match TLS ingress")

    ec2_vm_tf = (ROOT / "deploy/terraform/aws/ec2_vm.tf").read_text(encoding="utf-8")
    assert_true(
        'agent_vm_config  = file("${path.module}/../../otel/agent-vm.yaml")' in ec2_vm_tf,
        "ec2_vm.tf: user_data must load deploy/otel/agent-vm.yaml via file()",
    )
    vm_user_data = (ROOT / "deploy/vm/legacy-fares-user-data.sh.tftpl").read_text(encoding="utf-8")
    assert_true("${agent_vm_config}" in vm_user_data, "legacy-fares-user-data.sh.tftpl: missing shared agent_vm_config injection")
    assert_true(
        "cat >/opt/straits/otel/agent-vm.yaml <<'YAML'\n${agent_vm_config}\nYAML" in vm_user_data,
        "legacy-fares-user-data.sh.tftpl: VM collector config should be sourced from deploy/otel/agent-vm.yaml without manual duplication",
    )

    print("validate_deploy.py: OK")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"validate_deploy.py: FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
