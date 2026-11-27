from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "LearnLoop API"
    environment: str = "development"
    secret_key: str = "learnloop-dev-secret-change-in-production"
    access_token_expire_minutes: int = 60 * 24
    algorithm: str = "HS256"
    database_url: str = "sqlite:///./learnloop.db"
    cors_origins: str = "http://localhost:3000,chrome-extension://*"
    # openai | auto | mock | local
    # - openai/auto + OPENAI_API_KEY => live LLM
    # - mock/local => transcript-grounded local generation (still uses live captions)
    ai_provider: str = "auto"
    openai_api_key: str | None = None
    demo_mode: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
