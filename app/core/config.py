from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openai_api_key: SecretStr = Field(default=SecretStr(""))
    openai_base_url: str | None = Field(default=None)
    model_name: str = Field(default="gpt-4o-mini")
    log_level: str = Field(default="INFO")
    catalog_path: Path = Field(default=BASE_DIR / "data" / "catalog.json")
    prompts_dir: Path = Field(default=BASE_DIR / "prompts")
    max_input_chars: int = Field(default=4000)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
