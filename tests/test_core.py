import json

import pytest

from app.core.assistant import recommend_products
from app.core.catalog import (
    build_catalog_index,
    load_catalog,
    serialize_available_catalog,
)
from app.core.config import get_settings
from app.core.llm import LLMServiceError


class SequenceFakeLLM:
    def __init__(self, responses: list[str]) -> None:
        self._responses = list(responses)
        self.calls: list[tuple[str, str]] = []

    def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        self.calls.append((system_prompt, user_prompt))
        if not self._responses:
            raise RuntimeError("No more fake LLM responses queued.")
        return self._responses.pop(0)


def test_catalog_excludes_out_of_stock_from_llm_context() -> None:
    settings = get_settings()
    items = load_catalog(settings.catalog_path)
    index = build_catalog_index(items)

    assert len(items) == 12
    assert index["NX-CON-PS530"].stock == 0

    serialized = json.loads(serialize_available_catalog(items))
    skus = {entry["sku"] for entry in serialized}
    assert len(serialized) == 11
    assert "NX-CON-PS530" not in skus


def test_recommend_products_deterministic_pricing_and_budget() -> None:
    fake_llm = SequenceFakeLLM(
        [
            json.dumps(
                {
                    "intent": "bundle_build",
                    "bundle_title": "PC Esports Combo",
                    "summary": "Ultralight mouse and magnetic keyboard for FPS.",
                    "items": [
                        {
                            "sku": "NX-PER-GPROX2",
                            "quantity": 1,
                            "reason": "HERO 2 32K sensor and 60g ultralight weight.",
                        },
                        {
                            "sku": "NX-PER-WOOT60",
                            "quantity": 1,
                            "reason": "Magnetic switches with Rapid Trigger.",
                        },
                    ],
                    "confidence": 0.94,
                    "reply_message": "This combo covers speed and precision on PC.",
                }
            )
        ]
    )

    result = recommend_products(
        query="Looking for a competitive mouse and keyboard for FPS",
        budget_usd=350.0,
        llm_client=fake_llm,
    )

    assert len(fake_llm.calls) == 1
    assert result.total_price_usd == 333.99
    assert result.within_budget is True
    assert result.needs_specialist is False
    assert result.items[0].image_url.startswith("https://")


def test_self_repair_recovers_from_hallucinated_sku() -> None:
    bad_response = json.dumps(
        {
            "intent": "single_product",
            "bundle_title": "Invented Console",
            "summary": "Attempt with a non-existent catalog SKU.",
            "items": [
                {
                    "sku": "NX-FAKE-9999",
                    "quantity": 1,
                    "reason": "Product hallucinated by the model.",
                }
            ],
            "confidence": 0.88,
            "reply_message": "I suggest this console.",
        }
    )
    repaired_response = json.dumps(
        {
            "intent": "single_product",
            "bundle_title": "Steam Deck OLED 1TB",
            "summary": "Handheld console with a 90Hz HDR OLED screen.",
            "items": [
                {
                    "sku": "NX-HND-SDOL",
                    "quantity": 1,
                    "reason": "Ideal for travel gaming with an OLED screen.",
                }
            ],
            "confidence": 0.92,
            "reply_message": "The 1TB Steam Deck OLED is ideal for traveling.",
        }
    )
    fake_llm = SequenceFakeLLM([bad_response, repaired_response])

    result = recommend_products(
        query="I want an OLED handheld console",
        budget_usd=700.0,
        llm_client=fake_llm,
    )

    assert len(fake_llm.calls) == 2
    assert len(result.items) == 1
    assert result.items[0].sku == "NX-HND-SDOL"
    assert result.total_price_usd == 649.00


def test_self_repair_rejects_out_of_stock_item_after_second_failure() -> None:
    out_of_stock_payload = json.dumps(
        {
            "intent": "single_product",
            "bundle_title": "PS5 30th Anniversary",
            "summary": "Limited edition with zero stock available.",
            "items": [
                {
                    "sku": "NX-CON-PS530",
                    "quantity": 1,
                    "reason": "Collector's edition.",
                }
            ],
            "confidence": 0.90,
            "reply_message": "Here is the 30th Anniversary edition.",
        }
    )
    fake_llm = SequenceFakeLLM([out_of_stock_payload, out_of_stock_payload])

    with pytest.raises(LLMServiceError, match="failed validation after repair"):
        recommend_products(
            query="I want the 30th Anniversary limited edition",
            llm_client=fake_llm,
        )
    assert len(fake_llm.calls) == 2


def test_long_input_truncation_and_specialist_flag() -> None:
    fake_llm = SequenceFakeLLM(
        [
            json.dumps(
                {
                    "intent": "out_of_scope",
                    "bundle_title": "General Inquiry",
                    "summary": "The request does not specify a platform or hardware.",
                    "items": [],
                    "confidence": 0.32,
                    "reply_message": "A specialist can help you choose.",
                }
            )
        ]
    )

    oversized_query = "I need help choosing a gaming console " * 200
    result = recommend_products(query=oversized_query, llm_client=fake_llm)

    assert result.needs_specialist is True
    assert result.total_price_usd == 0.0
    assert result.within_budget is None
    assert len(result.warnings) == 1
    assert "truncated" in result.warnings[0]
