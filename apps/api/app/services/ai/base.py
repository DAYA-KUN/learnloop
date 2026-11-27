from abc import ABC, abstractmethod
from typing import Any

from app.core.config import get_settings


class AIProvider(ABC):
    @abstractmethod
    def segment_topics(
        self,
        title: str,
        segments: list[dict],
        duration: float,
        description_chapters: list[dict] | None = None,
    ) -> list[dict]:
        ...

    @abstractmethod
    def generate_summary(self, title: str, topics: list[dict], segments: list[dict]) -> dict:
        ...

    @abstractmethod
    def generate_notes(self, title: str, topics: list[dict]) -> list[dict]:
        ...

    @abstractmethod
    def generate_quizzes(self, title: str, topics: list[dict], difficulty: str = "medium") -> list[dict]:
        ...

    @abstractmethod
    def evaluate_short_answer(self, prompt: str, expected_concepts: list[str], answer: str) -> dict:
        ...

    @abstractmethod
    def generate_insights(self, metrics: dict[str, Any]) -> list[dict]:
        ...


def get_ai_provider() -> AIProvider:
    """
    - AI_PROVIDER=openai (and OPENAI_API_KEY set) => live OpenAI
    - otherwise => transcript-grounded local generator using live captions
    """
    settings = get_settings()
    if settings.ai_provider == "openai" and settings.openai_api_key:
        from app.services.ai.openai_provider import OpenAIProvider

        return OpenAIProvider(settings.openai_api_key)

    from app.services.ai.mock_provider import MockAIProvider

    return MockAIProvider()
