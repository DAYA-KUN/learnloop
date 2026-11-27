"""Live OpenAI-backed provider. Falls back to transcript-grounded local provider on failure."""

from __future__ import annotations

import json
from typing import Any

import httpx

from app.services.ai.base import AIProvider
from app.services.ai.mock_provider import MockAIProvider


class OpenAIProvider(AIProvider):
    def __init__(self, api_key: str):
        self.api_key = api_key
        self.fallback = MockAIProvider()
        self.model = "gpt-4o-mini"

    def _chat(self, system: str, user: str) -> str | None:
        try:
            resp = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "temperature": 0.2,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                    "response_format": {"type": "json_object"},
                },
                timeout=60.0,
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"]
        except Exception:
            return None

    def _transcript_excerpt(self, segments: list[dict], limit: int = 180) -> str:
        lines = []
        for s in segments[:limit]:
            lines.append(f"[{s.get('start_seconds', 0):.0f}s] {s.get('text', '')}")
        return "\n".join(lines)

    def segment_topics(
        self,
        title: str,
        segments: list[dict],
        duration: float,
        description_chapters: list[dict] | None = None,
    ) -> list[dict]:
        if description_chapters and len(description_chapters) >= 2:
            return self.fallback.segment_topics(
                title, segments, duration, description_chapters=description_chapters
            )
        raw = self._chat(
            (
                "You segment educational video transcripts into 3-6 topics. "
                "Return JSON: {\"topics\":[{\"title\",\"summary\",\"start_seconds\",\"end_seconds\",\"order_index\"}]}. "
                "Use only evidence from the transcript. Times must be within duration."
            ),
            json.dumps(
                {
                    "title": title,
                    "duration": duration,
                    "transcript": self._transcript_excerpt(segments),
                }
            ),
        )
        if not raw:
            return self.fallback.segment_topics(title, segments, duration, description_chapters)
        try:
            topics = json.loads(raw).get("topics") or []
            if not topics:
                return self.fallback.segment_topics(title, segments, duration, description_chapters)
            # Attach local text windows for notes/quizzes enrichment
            for t in topics:
                start = float(t.get("start_seconds", 0))
                end = float(t.get("end_seconds", start + 1))
                t["_text"] = " ".join(
                    str(s.get("text", ""))
                    for s in segments
                    if start <= (float(s.get("start_seconds", 0)) + float(s.get("end_seconds", 0))) / 2 <= end
                )
            return topics
        except json.JSONDecodeError:
            return self.fallback.segment_topics(title, segments, duration)

    def generate_summary(self, title: str, topics: list[dict], segments: list[dict]) -> dict:
        raw = self._chat(
            (
                "Summarize an educational video from its transcript. "
                "Return JSON with overview, key_takeaways, concepts, conclusions, topic_summaries."
            ),
            json.dumps(
                {
                    "title": title,
                    "topics": [{"title": t.get("title"), "summary": t.get("summary")} for t in topics],
                    "transcript": self._transcript_excerpt(segments, 120),
                }
            ),
        )
        if not raw:
            return self.fallback.generate_summary(title, topics, segments)
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return self.fallback.generate_summary(title, topics, segments)

    def generate_notes(self, title: str, topics: list[dict]) -> list[dict]:
        raw = self._chat(
            (
                "Generate structured study notes from topic transcript excerpts. "
                "Return JSON {\"notes\":[{\"topic_title\",\"title\",\"content\"}]} with markdown content."
            ),
            json.dumps(
                {
                    "title": title,
                    "topics": [
                        {
                            "title": t.get("title"),
                            "summary": t.get("summary"),
                            "transcript_excerpt": (t.get("_text") or "")[:1200],
                        }
                        for t in topics
                    ],
                }
            ),
        )
        if not raw:
            return self.fallback.generate_notes(title, topics)
        try:
            return json.loads(raw).get("notes") or self.fallback.generate_notes(title, topics)
        except json.JSONDecodeError:
            return self.fallback.generate_notes(title, topics)

    def generate_quizzes(self, title: str, topics: list[dict], difficulty: str = "medium") -> list[dict]:
        raw = self._chat(
            (
                "Generate checkpoint quizzes grounded ONLY in the provided transcript excerpts. "
                "Return JSON {\"quizzes\":[{\"title\",\"trigger_seconds\",\"topic_title\",\"questions\":"
                "[{\"question_type\",\"prompt\",\"explanation\",\"difficulty\",\"options\":"
                "[{\"label\",\"text\",\"is_correct\"}]}]}]}. "
                "Prefer multiple_choice and true_false. Exactly one correct option."
            ),
            json.dumps(
                {
                    "title": title,
                    "difficulty": difficulty,
                    "topics": [
                        {
                            "title": t.get("title"),
                            "end_seconds": t.get("end_seconds"),
                            "transcript_excerpt": (t.get("_text") or t.get("summary") or "")[:1500],
                        }
                        for t in topics
                    ],
                }
            ),
        )
        if not raw:
            return self.fallback.generate_quizzes(title, topics, difficulty)
        try:
            quizzes = json.loads(raw).get("quizzes")
            return quizzes or self.fallback.generate_quizzes(title, topics, difficulty)
        except json.JSONDecodeError:
            return self.fallback.generate_quizzes(title, topics, difficulty)

    def evaluate_short_answer(self, prompt: str, expected_concepts: list[str], answer: str) -> dict:
        return self.fallback.evaluate_short_answer(prompt, expected_concepts, answer)

    def generate_insights(self, metrics: dict[str, Any]) -> list[dict]:
        return self.fallback.generate_insights(metrics)
