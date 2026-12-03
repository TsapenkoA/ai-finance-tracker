from pydantic import Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: PostgresDsn = Field(
        default="postgresql+psycopg://finance:finance_local@localhost:5432/finance",
        repr=False,
    )
    cors_origins: list[str] = ["http://localhost:5173"]
    gemini_api_key: SecretStr = Field(default=SecretStr(""), repr=False)
    gemini_model: str = Field(
        default="gemini-3.5-flash-lite", pattern=r"^[A-Za-z0-9._-]+$"
    )
    gemini_timeout_seconds: float = Field(default=25, ge=1, le=60)
