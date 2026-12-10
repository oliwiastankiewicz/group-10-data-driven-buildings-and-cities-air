"""Groq transport construction at the external-system boundary."""
from groq import Groq

from ..config import Settings
from ..services.chat import ChatUnavailable


def create_client(settings: Settings):
    if not settings.groq_api_key:
        raise ChatUnavailable("Chat is unavailable: GROQ_API_KEY is not configured.")
    return Groq(api_key=settings.groq_api_key, timeout=20.0, max_retries=1)
