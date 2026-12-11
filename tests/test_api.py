import json

from fastapi.testclient import TestClient

from app.api.routes import get_llm_client
from app.core.llm import LLMServiceError
from app.main import create_app


class StaticFakeLLM:
    def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        return json.dumps(
            {
                "intent": "bundle_build",
                "bundle_title": "PS5 Pro + Storage Bundle",
                "summary": "4K console with 2TB NVMe expansion included.",
                "items": [
                    {
                        "sku": "NX-CON-PS5P",
                        "quantity": 1,
                        "reason": "Next-generation 4K console.",
                    },
                    {
                        "sku": "NX-STO-SN850X2",
                        "quantity": 1,
                        "reason": "PCIe Gen4 SSD with PS5-compatible heatsink.",
                    },
                ],
                "confidence": 0.96,
                "reply_message": (
                    "This bundle gives you 4TB total storage for 4K gaming."
                ),
            }
        )


class FailingFakeLLM:
    def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        raise LLMServiceError("Simulated upstream provider timeout")


def test_health_hides_llm_model_and_reports_catalog() -> None:
    client = TestClient(create_app())
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "nexusgear-store"
    assert data["catalog_count"] == 12
    assert "model" not in data


def test_catalog_and_options_endpoints() -> None:
    client = TestClient(create_app())

    in_stock_res = client.get("/api/v1/catalog")
    assert in_stock_res.status_code == 200
    items = in_stock_res.json()
    assert len(items) == 11
    assert all(item["stock"] > 0 for item in items)
    assert all(item["image_url"].startswith("https://") for item in items)

    all_res = client.get("/api/v1/catalog?in_stock_only=false")
    assert all_res.status_code == 200
    assert len(all_res.json()) == 12

    opts_res = client.get("/api/v1/options")
    assert opts_res.status_code == 200
    opts = opts_res.json()
    assert "console" in opts["categories"]
    assert "bundle_build" in opts["intents"]


def test_assist_endpoint_returns_verified_bundle() -> None:
    application = create_app()
    application.dependency_overrides[get_llm_client] = lambda: StaticFakeLLM()
    client = TestClient(application)

    response = client.post(
        "/api/v1/assist",
        json={"query": "I want a PS5 Pro with a 2TB SSD", "budget_usd": 900.0},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "bundle_build"
    assert body["total_price_usd"] == 869.98
    assert body["within_budget"] is True
    assert len(body["items"]) == 2


def test_assist_endpoint_validation_and_upstream_error() -> None:
    application = create_app()
    client = TestClient(application)

    empty_res = client.post("/api/v1/assist", json={"query": "    "})
    assert empty_res.status_code == 422

    application.dependency_overrides[get_llm_client] = lambda: FailingFakeLLM()
    err_res = client.post(
        "/api/v1/assist",
        json={"query": "Looking for a standalone VR headset"},
    )
    assert err_res.status_code == 502
    assert "unavailable" in err_res.json()["detail"].lower()


def test_storefront_static_assets_served() -> None:
    client = TestClient(create_app())
    for path in ("/", "/styles.css", "/app.js"):
        res = client.get(path)
        assert res.status_code == 200
