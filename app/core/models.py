from enum import StrEnum

from pydantic import (
    BaseModel,
    Field,
    ValidationInfo,
    field_validator,
    model_validator,
)


class ProductCategory(StrEnum):
    CONSOLE = "console"
    HANDHELD = "handheld"
    PERIPHERAL = "peripheral"
    STORAGE = "storage"
    GAME = "game"
    VR = "vr"


class CustomerIntent(StrEnum):
    BUNDLE_BUILD = "bundle_build"
    SINGLE_PRODUCT = "single_product"
    UPGRADE_ADVICE = "upgrade_advice"
    COMPATIBILITY_CHECK = "compatibility_check"
    OUT_OF_SCOPE = "out_of_scope"


class CatalogItem(BaseModel):
    sku: str
    name: str
    category: ProductCategory
    price_usd: float = Field(gt=0)
    stock: int = Field(ge=0)
    specs: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)


class LLMItemSelection(BaseModel):
    sku: str = Field(..., min_length=3, max_length=32)
    quantity: int = Field(default=1, ge=1, le=5)
    reason: str = Field(..., min_length=5, max_length=200)


class LLMRecommendationOutput(BaseModel):
    intent: CustomerIntent
    bundle_title: str = Field(..., min_length=3, max_length=100)
    summary: str = Field(..., min_length=10, max_length=300)
    items: list[LLMItemSelection] = Field(default_factory=list, max_length=6)
    confidence: float = Field(..., ge=0.0, le=1.0)
    reply_message: str = Field(..., min_length=10, max_length=800)

    @model_validator(mode="after")
    def validate_against_catalog(
        self, info: ValidationInfo
    ) -> "LLMRecommendationOutput":
        context = info.context or {}
        catalog: dict[str, CatalogItem] | None = context.get("catalog")

        if catalog is not None:
            seen_skus: set[str] = set()
            for selection in self.items:
                if selection.sku in seen_skus:
                    raise ValueError(
                        f"Duplicate SKU '{selection.sku}' in items; "
                        "combine quantities into a single entry."
                    )
                seen_skus.add(selection.sku)

                if selection.sku not in catalog:
                    raise ValueError(
                        f"SKU '{selection.sku}' does not exist in the store catalog."
                    )

                product = catalog[selection.sku]
                if product.stock < selection.quantity:
                    raise ValueError(
                        f"SKU '{selection.sku}' ({product.name}) has insufficient "
                        f"stock (available: {product.stock}, "
                        f"requested: {selection.quantity})."
                    )

        if (
            self.intent != CustomerIntent.OUT_OF_SCOPE
            and len(self.items) == 0
            and self.confidence >= 0.5
        ):
            raise ValueError(
                "At least one valid catalog SKU is required when intent is "
                "in-scope and confidence >= 0.5."
            )

        return self


class EnrichedLineItem(BaseModel):
    sku: str
    name: str
    category: ProductCategory
    unit_price_usd: float
    quantity: int
    subtotal_usd: float
    reason: str


class AssistRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=10000)
    budget_usd: float | None = Field(default=None, gt=0, le=50000)

    @field_validator("query")
    @classmethod
    def strip_and_validate_query(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Customer query cannot be empty or whitespace only.")
        return cleaned


class AssistResponse(BaseModel):
    intent: CustomerIntent
    bundle_title: str
    summary: str
    items: list[EnrichedLineItem]
    total_price_usd: float
    within_budget: bool | None
    confidence: float
    needs_specialist: bool
    reply_message: str
    warnings: list[str] = Field(default_factory=list)

    @classmethod
    def from_llm_output(
        cls,
        llm_output: LLMRecommendationOutput,
        catalog: dict[str, CatalogItem],
        budget_usd: float | None = None,
        warnings: list[str] | None = None,
    ) -> "AssistResponse":
        enriched_items: list[EnrichedLineItem] = []
        for selection in llm_output.items:
            product = catalog[selection.sku]
            subtotal = round(product.price_usd * selection.quantity, 2)
            enriched_items.append(
                EnrichedLineItem(
                    sku=product.sku,
                    name=product.name,
                    category=product.category,
                    unit_price_usd=product.price_usd,
                    quantity=selection.quantity,
                    subtotal_usd=subtotal,
                    reason=selection.reason,
                )
            )

        total_price = round(sum(item.subtotal_usd for item in enriched_items), 2)
        within_budget = (total_price <= budget_usd) if budget_usd is not None else None

        return cls(
            intent=llm_output.intent,
            bundle_title=llm_output.bundle_title,
            summary=llm_output.summary,
            items=enriched_items,
            total_price_usd=total_price,
            within_budget=within_budget,
            confidence=llm_output.confidence,
            needs_specialist=llm_output.confidence < 0.5,
            reply_message=llm_output.reply_message,
            warnings=warnings or [],
        )
