import json

from app.core.assistant import recommend_products
from app.core.catalog import load_catalog
from app.core.config import get_settings
from app.core.models import AssistRequest, ChatTurn


class CapturingFakeLLM:
    def __init__(self) -> None:
        self.last_user_prompt = ""

    def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        self.last_user_prompt = user_prompt
        catalog = load_catalog(get_settings().catalog_path)
        valid_item = next(
            (i for i in catalog if getattr(i, "in_stock", True)),
            catalog[0],
        )
        return json.dumps(
            {
                "intent": "bundle_build",
                "confidence": 0.94,
                "bundle_title": "Follow-Up Portable Setup",
                "summary": "Adjusted recommendation from prior chat context.",
                "reply_message": (
                    "Based on your previous handheld request, "
                    "here is a great follow-up pick."
                ),
                "needs_specialist": False,
                "items": [
                    {
                        "sku": valid_item.sku,
                        "quantity": 1,
                        "reason": "Compatible addition for your handheld setup.",
                    }
                ],
            }
        )


def test_assist_request_accepts_conversation_history() -> None:
    req = AssistRequest(
        query="What if I lower my budget to $500?",
        budget_usd=500,
        history=[
            ChatTurn(role="user", content="I want a handheld console for AAA games"),
            ChatTurn(role="assistant", content="Recommended Steam Deck OLED 1TB"),
        ],
    )
    assert len(req.history) == 2
    assert req.history[0].role == "user"


def test_recommend_products_includes_history_in_prompt() -> None:
    fake_llm = CapturingFakeLLM()
    history = [
        ChatTurn(role="user", content="Looking for a portable handheld console"),
        ChatTurn(role="assistant", content="Recommended Steam Deck OLED (1TB)"),
    ]
    res = recommend_products(
        query="Can you suggest wireless headphones to pair with it?",
        budget_usd=900,
        history=history,
        llm_client=fake_llm,
    )
    assert "CONVERSATION HISTORY" in fake_llm.last_user_prompt
    assert "Looking for a portable handheld console" in fake_llm.last_user_prompt
    assert res.bundle_title == "Follow-Up Portable Setup"
