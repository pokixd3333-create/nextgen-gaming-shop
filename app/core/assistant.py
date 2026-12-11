import logging

from pydantic import ValidationError

from app.core.catalog import (
    build_catalog_index,
    load_catalog,
    serialize_available_catalog,
)
from app.core.config import Settings, get_settings
from app.core.llm import LLMClient, LLMServiceError, OpenAILLMClient
from app.core.models import AssistResponse, ChatTurn, LLMRecommendationOutput
from app.core.prompts import PromptLoader

logger = logging.getLogger(__name__)


def recommend_products(
    query: str,
    budget_usd: float | None = None,
    history: list[ChatTurn] | None = None,
    llm_client: LLMClient | None = None,
    settings: Settings | None = None,
) -> AssistResponse:
    active_settings = settings or get_settings()
    cleaned_query = query.strip()
    if not cleaned_query:
        raise ValueError("Customer query cannot be empty.")

    warnings: list[str] = []
    if len(cleaned_query) > active_settings.max_input_chars:
        cleaned_query = cleaned_query[: active_settings.max_input_chars]
        warnings.append(
            f"Input query exceeded {active_settings.max_input_chars} "
            "characters and was truncated."
        )

    catalog_items = load_catalog(active_settings.catalog_path)
    catalog_index = build_catalog_index(catalog_items)
    catalog_json = serialize_available_catalog(catalog_items)

    prompt_loader = PromptLoader(active_settings.prompts_dir)
    system_prompt = prompt_loader.load("system.md")
    user_prompt = prompt_loader.render_recommend(
        customer_query=cleaned_query,
        catalog_json=catalog_json,
        budget_usd=budget_usd,
    )
    if history:
        recent_turns = history[-10:]
        formatted_turns = "\n".join(
            f"- {turn.role.upper()}: {turn.content.strip()}"
            for turn in recent_turns
            if turn.content.strip()
        )
        if formatted_turns:
            user_prompt = (
                "=== CONVERSATION HISTORY (USE FOR FOLLOW-UP CONTEXT) ===\n"
                f"{formatted_turns}\n\n"
                "=== CURRENT CUSTOMER REQUEST ===\n"
                f"{user_prompt}"
            )

    client = llm_client or OpenAILLMClient(active_settings)
    raw_output = client.complete_json(system_prompt, user_prompt)

    try:
        parsed = LLMRecommendationOutput.model_validate_json(
            raw_output,
            context={"catalog": catalog_index},
        )
    except ValidationError as first_err:
        logger.warning(
            "Initial LLM output failed validation; triggering 1-pass self-repair."
        )
        repair_prompt = prompt_loader.render_repair(
            validation_error=str(first_err),
            invalid_output=raw_output,
            catalog_json=catalog_json,
        )
        repaired_raw = client.complete_json(system_prompt, repair_prompt)
        try:
            parsed = LLMRecommendationOutput.model_validate_json(
                repaired_raw,
                context={"catalog": catalog_index},
            )
        except ValidationError as second_err:
            raise LLMServiceError(
                f"LLM output failed validation after repair: {second_err}"
            ) from second_err

    return AssistResponse.from_llm_output(
        llm_output=parsed,
        catalog=catalog_index,
        budget_usd=budget_usd,
        warnings=warnings,
    )
