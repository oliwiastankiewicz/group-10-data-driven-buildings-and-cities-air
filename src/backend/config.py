"""Application configuration; secrets come only from the environment."""
import os
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    groq_api_key: str | None = None
    model: str = "openai/gpt-oss-120b"
    timezone: str = "Europe/Amsterdam"

    @classmethod
    def from_env(cls):
        backend_dir = Path(__file__).resolve().parent
        load_dotenv(backend_dir.parent.parent / ".env")
        load_dotenv(backend_dir / ".env")
        settings = cls(
            groq_api_key=os.getenv("GROQ_API_KEY"),
            model=os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
            timezone=os.getenv("SHADEPATH_TIMEZONE", "Europe/Amsterdam"),
        )
        ZoneInfo(settings.timezone)
        return settings
