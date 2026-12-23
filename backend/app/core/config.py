from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "GeoTrace IP SOC & Threat Intelligence API"
    app_version: str = "3.0.0"

    ipwho_api_key: str = Field(default="", validation_alias="IPWHO_API_KEY")
    abuseipdb_api_key: str = Field(default="", validation_alias="ABUSEIPDB_API_KEY")
    allowed_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        validation_alias=AliasChoices("ALLOWED_ORIGINS", "CORS_ORIGINS"),
    )
    rate_limit: str = Field(default="30/minute", validation_alias="RATE_LIMIT")

    database_url: str = Field(
        default="sqlite:///./geotrace.db",
        validation_alias="DATABASE_URL",
    )
    redis_url: str = Field(default="", validation_alias="REDIS_URL")
    watchlist_interval_minutes: int = Field(
        default=60,
        ge=1,
        le=1440,
        validation_alias="WATCHLIST_INTERVAL_MINUTES",
    )
    alert_webhook_url: str = Field(default="", validation_alias="ALERT_WEBHOOK_URL")
    log_max_bytes: int = Field(default=5 * 1024 * 1024, ge=1024)

    cache_ttl_seconds: int = Field(default=3600, ge=60, le=86400)
    cache_max_size: int = Field(default=1024, ge=32, le=10000)
    request_timeout_seconds: float = Field(default=10.0, ge=2.0, le=30.0)
    bulk_max_items: int = Field(default=20, ge=1, le=50)

    @property
    def cors_origins(self) -> list[str]:
        origins = [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]
        return origins or ["http://localhost:3000"]

    @property
    def active_provider(self) -> str:
        return "ipwho" if self.ipwho_api_key.strip() else "ip-api"

    @property
    def abuseipdb_enabled(self) -> bool:
        return bool(self.abuseipdb_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
