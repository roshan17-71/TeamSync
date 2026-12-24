import os
from functools import lru_cache
from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Application settings loaded from environment variables."""

    def __init__(self) -> None:
        self.supabase_url: str = os.getenv("SUPABASE_URL", "").rstrip("/")
        self.supabase_secret_key: str = os.getenv("SUPABASE_SECRET_KEY", "")
        self.github_token: str = os.getenv("GITHUB_TOKEN", "").strip()
        self.ai_provider: str = os.getenv("AI_PROVIDER", "gemini").strip().lower()
        self.ai_api_key: str = os.getenv("AI_API_KEY", "").strip()
        self.ai_model: str = os.getenv("AI_MODEL", "").strip()

    def validate(self) -> None:
        if not self.supabase_url:
            raise RuntimeError("SUPABASE_URL is not configured in backend/.env")
        if not self.supabase_secret_key:
            raise RuntimeError("SUPABASE_SECRET_KEY is not configured in backend/.env")


@lru_cache
def get_settings() -> Settings:
    return Settings()

