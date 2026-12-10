import logging
import time
from typing import Protocol

from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    OpenAI,
    RateLimitError,
)

from app.core.config import Settings

logger = logging.getLogger(__name__)


class LLMServiceError(Exception):
    """Raised when the upstream LLM provider fails or returns invalid output."""


class LLMClient(Protocol):
    def complete_json(self, system_prompt: str, user_prompt: str) -> str: ...


class OpenAILLMClient:
    def __init__(
        self,
        settings: Settings,
        max_retries: int = 3,
        base_delay: float = 0.5,
    ) -> None:
        api_key = settings.openai_api_key.get_secret_value().strip()
        if (
            not api_key
            or api_key.startswith("sk-proj-reemplaza")
            or api_key.startswith("gsk_reemplaza")
        ):
            raise LLMServiceError(
                "OPENAI_API_KEY is missing or still uses the placeholder value."
            )
        self.client = OpenAI(
            api_key=api_key,
            base_url=settings.openai_base_url,
            timeout=30.0,
        )
        self.model_name = settings.model_name
        self.max_retries = max_retries
        self.base_delay = base_delay

    def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        last_error: Exception | None = None

        for attempt in range(1, self.max_retries + 1):
            try:
                response = self.client.chat.completions.create(
                    model=self.model_name,
                    temperature=0.1,
                    response_format={"type": "json_object"},
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                )
                request_id = getattr(response, "_request_id", "n/a")
                logger.info(
                    "LLM completion succeeded | model=%s attempt=%d request_id=%s",
                    self.model_name,
                    attempt,
                    request_id,
                )
                content = response.choices[0].message.content
                if not content:
                    raise LLMServiceError("LLM returned an empty response body.")
                return content

            except (
                APIConnectionError,
                APITimeoutError,
                RateLimitError,
                APIStatusError,
            ) as exc:
                if isinstance(exc, APIStatusError) and exc.status_code < 500:
                    raise LLMServiceError(
                        f"Upstream LLM rejected request (HTTP {exc.status_code})."
                    ) from exc

                last_error = exc
                logger.warning(
                    "Transient LLM error on attempt %d/%d: %s",
                    attempt,
                    self.max_retries,
                    type(exc).__name__,
                )
                if attempt < self.max_retries:
                    time.sleep(self.base_delay * (2 ** (attempt - 1)))

        err_name = type(last_error).__name__
        raise LLMServiceError(
            f"LLM failed after {self.max_retries} attempts ({err_name})."
        ) from last_error
