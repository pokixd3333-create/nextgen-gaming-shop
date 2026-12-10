import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.core.llm import LLMServiceError

BASE_DIR = Path(__file__).resolve().parents[1]
FRONTEND_DIR = BASE_DIR / "frontend"


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(
        level=getattr(logging, settings.log_level.upper(), logging.INFO),
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )

    application = FastAPI(
        title="NexusGear AI — Next-Gen Gaming Shop",
        version="0.1.0",
        description=(
            "Automated AI gaming concierge with strict SKU anti-hallucination "
            "validation and deterministic bundle pricing."
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(LLMServiceError)
    async def handle_llm_service_error(
        request: Request, exc: LLMServiceError
    ) -> JSONResponse:
        logging.getLogger(__name__).error("Upstream LLM failure: %s", exc)
        return JSONResponse(
            status_code=502,
            content={
                "detail": (
                    "The AI recommendation service is temporarily unavailable. "
                    "Please try again shortly."
                )
            },
        )

    application.include_router(api_router, prefix="/api/v1")

    if FRONTEND_DIR.exists():
        application.mount(
            "/",
            StaticFiles(directory=FRONTEND_DIR, html=True),
            name="frontend",
        )

    return application


app = create_app()
