from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.core.assistant import recommend_products
from app.core.catalog import load_catalog
from app.core.config import Settings, get_settings
from app.core.llm import LLMClient, OpenAILLMClient
from app.core.models import (
    AssistRequest,
    AssistResponse,
    CatalogItem,
    CustomerIntent,
    ProductCategory,
)

router = APIRouter(tags=["store-api"])


class HealthResponse(BaseModel):
    status: str
    service: str
    model: str
    catalog_count: int


class StoreOptionsResponse(BaseModel):
    categories: list[str]
    intents: list[str]


def get_llm_client(
    settings: Annotated[Settings, Depends(get_settings)],
) -> LLMClient:
    return OpenAILLMClient(settings)


@router.get("/health", response_model=HealthResponse)
def health_check(
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthResponse:
    try:
        items = load_catalog(settings.catalog_path)
    except FileNotFoundError:
        items = []

    return HealthResponse(
        status="ok",
        service="nexusgear-ai",
        model=settings.model_name,
        catalog_count=len(items),
    )


@router.get("/catalog", response_model=list[CatalogItem])
def list_catalog(
    settings: Annotated[Settings, Depends(get_settings)],
    in_stock_only: Annotated[
        bool, Query(description="Exclude products with zero stock")
    ] = True,
) -> list[CatalogItem]:
    try:
        items = load_catalog(settings.catalog_path)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=500, detail="Store catalog is unavailable."
        ) from exc

    if in_stock_only:
        return [item for item in items if item.stock > 0]
    return items


@router.get("/options", response_model=StoreOptionsResponse)
def get_store_options() -> StoreOptionsResponse:
    return StoreOptionsResponse(
        categories=[cat.value for cat in ProductCategory],
        intents=[intent.value for intent in CustomerIntent],
    )


@router.post("/assist", response_model=AssistResponse)
def create_recommendation(
    payload: AssistRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    llm_client: Annotated[LLMClient, Depends(get_llm_client)],
) -> AssistResponse:
    try:
        return recommend_products(
            query=payload.query,
            budget_usd=payload.budget_usd,
            llm_client=llm_client,
            settings=settings,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
