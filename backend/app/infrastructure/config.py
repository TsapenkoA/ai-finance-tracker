from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, PostgresDsn, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: PostgresDsn | None = Field(default=None, repr=False)
    postgres_db: str = "finance"
    postgres_user: str = "finance"
    postgres_password: SecretStr = Field(default=SecretStr("finance_local"), repr=False)
    postgres_host: str = "localhost"
    postgres_port: int = Field(default=5432, ge=1, le=65535)
    cors_origins: list[str] = ["http://localhost:5173"]
    gemini_api_key: SecretStr = Field(default=SecretStr(""), repr=False)
    gemini_model: str = Field(default="gemini-3.5-flash-lite", pattern=r"^[A-Za-z0-9._-]+$")
    gemini_timeout_seconds: float = Field(default=25, ge=1, le=60)
    gemini_max_output_tokens: int = Field(default=4096, ge=256, le=8192)
    ai_requests_per_minute: int = Field(default=30, ge=1, le=300)
    app_timezone: str = "UTC"

    @model_validator(mode="after")
    def database_connection(self):
        if self.database_url is None:
            value = URL.create(
                "postgresql+psycopg",
                username=self.postgres_user,
                password=self.postgres_password.get_secret_value(),
                host=self.postgres_host,
                port=self.postgres_port,
                database=self.postgres_db,
            )
            self.database_url = PostgresDsn(value.render_as_string(hide_password=False))
        return self

    @field_validator("app_timezone")
    @classmethod
    def valid_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise ValueError("Use a valid IANA timezone for APP_TIMEZONE.") from None
        return value
