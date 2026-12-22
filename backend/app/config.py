"""Runtime settings, read from environment variables (or a local .env file). Nothing secret lives in code."""

from functools import cached_property

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Required. Example shape: postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
    database_url: str = Field(..., alias="DATABASE_URL")
    # Comma-separated list of allowed frontend origins, e.g. "http://localhost:8080,https://myapp.vercel.app"
    cors_origins: str = Field("http://localhost:5173,http://localhost:8080", alias="CORS_ORIGINS")
    # Load data/properties.json into an empty database on startup.
    seed_on_startup: bool = Field(True, alias="SEED_ON_STARTUP")

    @cached_property
    def sqlalchemy_url(self) -> str:
        """Hosts like Neon and Render hand out postgres:// URLs; SQLAlchemy needs the driver named."""
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix) :]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        # Browsers send the origin without a trailing slash, so "https://x.app/" would never match.
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip().rstrip("/")]
