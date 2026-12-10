import json
from pathlib import Path

from app.core.models import CatalogItem


def load_catalog(catalog_path: Path) -> list[CatalogItem]:
    if not catalog_path.exists():
        raise FileNotFoundError(f"Catalog file not found at: {catalog_path}")

    raw_data = json.loads(catalog_path.read_text(encoding="utf-8"))
    return [CatalogItem.model_validate(entry) for entry in raw_data]


def build_catalog_index(items: list[CatalogItem]) -> dict[str, CatalogItem]:
    return {item.sku: item for item in items}


def serialize_available_catalog(items: list[CatalogItem]) -> str:
    available = [item.model_dump(mode="json") for item in items if item.stock > 0]
    return json.dumps(available, indent=2, ensure_ascii=False)
