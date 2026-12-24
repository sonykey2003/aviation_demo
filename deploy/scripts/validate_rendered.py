#!/usr/bin/env python3
from __future__ import annotations

import pathlib
import re
import sys
from collections.abc import Iterable
from typing import Any

import yaml


VAR_REF_RE = re.compile(r"\$\(([A-Z0-9_]+)\)")


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)


def load_docs(path: pathlib.Path) -> list[dict[str, Any]]:
    with path.open("r", encoding="utf-8") as f:
        return [d for d in yaml.safe_load_all(f) if d]


def get_ns(doc: dict[str, Any]) -> str:
    return doc.get("metadata", {}).get("namespace", "default")


def iter_workload_containers(workload: dict[str, Any]) -> Iterable[dict[str, Any]]:
    template = workload.get("spec", {}).get("template", {})
    return template.get("spec", {}).get("containers", []) or []


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        raise SystemExit("usage: validate_rendered.py <rendered.yaml>")
    docs = load_docs(pathlib.Path(argv[1]))

    by_kind: dict[str, list[dict[str, Any]]] = {}
    for d in docs:
        by_kind.setdefault(d.get("kind", "Unknown"), []).append(d)

    required_namespaces = {"web", "core", "ai", "data", "observability"}
    ns_docs = by_kind.get("Namespace", [])
    ns_found = {d["metadata"]["name"] for d in ns_docs}
    if ns_docs:
        assert_true(required_namespaces.issubset(ns_found), f"missing namespaces: {sorted(required_namespaces - ns_found)}")

    workloads: list[dict[str, Any]] = []
    for kind in ("Deployment", "StatefulSet", "DaemonSet"):
        workloads.extend(by_kind.get(kind, []))

    probe_required = {
        "web",
        "gateway",
        "chaos-control",
        "booking-svc",
        "legacy-fares",
        "loyalty-svc",
        "checkin-svc",
        "notify-worker",
        "assistant-svc",
        "litellm",
        "mock-llm",
    }

    for wl in workloads:
        metadata_labels = wl.get("metadata", {}).get("labels", {})
        pod_labels = wl.get("spec", {}).get("template", {}).get("metadata", {}).get("labels", {})
        for key in ("app.kubernetes.io/name", "app.kubernetes.io/part-of", "app.kubernetes.io/component", "app.kubernetes.io/version"):
            assert_true(key in metadata_labels, f"{wl['metadata']['name']}: missing workload label {key}")
            assert_true(key in pod_labels, f"{wl['metadata']['name']}: missing pod label {key}")

        for container in iter_workload_containers(wl):
            c_name = container.get("name", "")
            if c_name not in probe_required:
                continue
            expected_probe = "/health/liveliness" if c_name == "litellm" else "/healthz"
            readiness = ((container.get("readinessProbe") or {}).get("httpGet") or {}).get("path")
            liveness = ((container.get("livenessProbe") or {}).get("httpGet") or {}).get("path")
            assert_true(readiness == expected_probe, f"{wl['metadata']['name']}/{c_name}: readiness probe path must be {expected_probe}")
            assert_true(liveness == expected_probe, f"{wl['metadata']['name']}/{c_name}: liveness probe path must be {expected_probe}")

            env_names: set[str] = set()
            for env in container.get("env", []) or []:
                name = env.get("name")
                if name:
                    env_names.add(name)
                value = env.get("value")
                if isinstance(value, str):
                    for ref in VAR_REF_RE.findall(value):
                        assert_true(ref in env_names, f"{wl['metadata']['name']}/{c_name}: $(%s) used before env definition" % ref)

    secret_keys_by_ns_name: dict[tuple[str, str], set[str]] = {}
    for secret in by_kind.get("Secret", []):
        ns = get_ns(secret)
        name = secret.get("metadata", {}).get("name", "")
        keys = set((secret.get("stringData") or {}).keys()) | set((secret.get("data") or {}).keys())
        secret_keys_by_ns_name[(ns, name)] = keys

    for wl in workloads:
        ns = get_ns(wl)
        for container in iter_workload_containers(wl):
            c_name = container.get("name", "")
            for env in container.get("env", []) or []:
                secret_ref = (((env.get("valueFrom") or {}).get("secretKeyRef")) or {})
                if not secret_ref:
                    continue
                secret_name = secret_ref.get("name")
                secret_key = secret_ref.get("key")
                assert_true((ns, secret_name) in secret_keys_by_ns_name, f"{wl['metadata']['name']}/{c_name}: missing secret {ns}/{secret_name}")
                assert_true(
                    secret_key in secret_keys_by_ns_name[(ns, secret_name)],
                    f"{wl['metadata']['name']}/{c_name}: missing key {secret_key} in secret {ns}/{secret_name}",
                )

    svc_docs = by_kind.get("Service", [])
    np = {(d["metadata"]["namespace"], d["metadata"]["name"], d["spec"].get("type")) for d in svc_docs}
    assert_true(("data", "mysql-nodeport", "NodePort") in np, "mysql-nodeport NodePort missing")
    assert_true(("core", "chaos-control", "NodePort") in np, "chaos-control NodePort missing")
    assert_true(("observability", "otel-gateway", "NodePort") in np, "otel-gateway NodePort missing")

    role_docs = by_kind.get("Role", [])
    role_map = {(d["metadata"]["namespace"], d["metadata"]["name"]): d for d in role_docs}
    core_role = role_map.get(("core", "chaos-control-core"))
    assert_true(core_role is not None, "chaos-control-core role missing")
    rules = core_role["rules"]
    verbs = {v for r in rules for v in r.get("verbs", [])}
    for req in ("get", "list", "watch", "delete", "patch"):
        assert_true(req in verbs, f"chaos-control-core role missing verb {req}")

    job_docs = by_kind.get("Job", [])
    job_map = {(get_ns(d), d.get("metadata", {}).get("name", "")): d for d in job_docs}
    redpanda_topics = job_map.get(("data", "redpanda-topics"))
    seed_job = job_map.get(("core", "seed"))
    assert_true(seed_job is not None, "seed hook Job missing")
    if redpanda_topics is not None:
        redpanda_pull = redpanda_topics.get("spec", {}).get("template", {}).get("spec", {}).get("imagePullSecrets") or []
        if redpanda_pull:
            seed_pull = seed_job.get("spec", {}).get("template", {}).get("spec", {}).get("imagePullSecrets") or []
            assert_true(seed_pull, "seed hook Job missing imagePullSecrets while pull secret mode is enabled")

    print("validate_rendered.py: OK")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv))
    except Exception as exc:  # noqa: BLE001
        print(f"validate_rendered.py: FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
