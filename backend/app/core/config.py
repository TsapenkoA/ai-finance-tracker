from pydantic import Field, PostgresDsn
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
