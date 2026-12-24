from fastapi import FastAPI
from fastapi.testclient import TestClient

from straits_common.http import ApiError, TraceHeadersMiddleware, install_error_handlers


def _app():
    app = FastAPI()
    app.add_middleware(TraceHeadersMiddleware, service_name="test-svc")
    install_error_handlers(app, "test-svc")

    @app.get("/boom")
    def boom():
        raise ApiError(404, "BOOKING_NOT_FOUND", "No booking found")

    @app.get("/explode")
    def explode():
        raise RuntimeError("nope")

    return app


def test_error_shape_and_headers():
    client = TestClient(_app())
    response = client.get("/boom")
    body = response.json()
    assert response.status_code == 404
    assert body["error"]["code"] == "BOOKING_NOT_FOUND"
    assert body["error"]["service"] == "test-svc"
    assert "X-Trace-Id" in response.headers
    assert response.headers["X-Service-Name"] == "test-svc"


def test_unknown_route_is_mapped_to_contract_shape():
    client = TestClient(_app())
    response = client.get("/nope")
    body = response.json()
    assert response.status_code == 404
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["service"] == "test-svc"


def test_unhandled_error_keeps_contract_headers():
    client = TestClient(_app(), raise_server_exceptions=False)
    response = client.get("/explode")
    body = response.json()
    assert response.status_code == 500
    assert body["error"]["code"] == "INTERNAL_ERROR"
    assert response.headers["X-Service-Name"] == "test-svc"
