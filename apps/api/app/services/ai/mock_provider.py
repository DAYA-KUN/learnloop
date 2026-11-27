"""Transcript-grounded local AI provider (no API key required).

Uses the live caption text from the actual video to build topics, notes, and quizzes.
When OPENAI_API_KEY is set, OpenAIProvider is preferred instead.
"""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from typing import Any

from app.services.ai.base import AIProvider

STOP = {
    "the", "and", "for", "that", "this", "with", "from", "your", "have", "will",
    "are", "was", "were", "been", "being", "they", "them", "their", "what", "when",
    "where", "which", "while", "about", "into", "over", "such", "than", "then",
    "there", "these", "those", "would", "could", "should", "just", "like", "also",
    "very", "much", "more", "some", "only", "other", "into", "out", "our", "you",
    "can", "all", "any", "but", "not", "how", "why", "who", "its", "it's", "we",
}


def _stable_pick(seed: str, options: list[str]) -> str:
    digest = hashlib.md5(seed.encode()).hexdigest()
    return options[int(digest[:8], 16) % len(options)]


def _words(text: str) -> list[str]:
    return [w.lower() for w in re.findall(r"[A-Za-z][A-Za-z0-9\-]{2,}", text)]


_JUNK_LINE = re.compile(
    r"^\s*(\[music\]|\[applause\]|\[laughter\]|♪+|♫+)\s*$",
    re.I,
)


def _clean_line(text: str) -> str:
    t = str(text or "")
    t = re.sub(r"\[(music|applause|laughter|cheers)\]", " ", t, flags=re.I)
    t = re.sub(r"[♪♫]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip(" -–—•\t")
    # Collapse accidental immediate phrase repeats
    t = re.sub(r"\b(.{8,}?)\s+\1\b", r"\1", t, flags=re.I)
    return t.strip()


def _segment_text(segments: list[dict], start: float, end: float) -> str:
    parts = []
    for s in segments:
        mid = (float(s.get("start_seconds", 0)) + float(s.get("end_seconds", 0))) / 2
        if start <= mid <= end:
            line = _clean_line(s.get("text", ""))
            if line and not _JUNK_LINE.match(line):
                parts.append(line)
    return " ".join(parts).strip()


def _caption_bullets(segments: list[dict], start: float, end: float, limit: int = 14) -> list[str]:
    """Line-by-line caption points for notes (deduped, cleaned)."""
    out: list[str] = []
    seen: set[str] = set()
    for s in segments:
        mid = (float(s.get("start_seconds", 0)) + float(s.get("end_seconds", 0))) / 2
        if not (start <= mid <= end):
            continue
        line = _clean_line(s.get("text", ""))
        if not line or len(line) < 3 or _JUNK_LINE.match(line):
            continue
        key = line.lower()
        if key in seen:
            continue
        if any(key in prev or prev in key for prev in seen if len(prev) > 12):
            continue
        seen.add(key)
        out.append(line)
        if len(out) >= limit:
            break
    return out


def _key_phrases(text: str, limit: int = 6) -> list[str]:
    words = [w for w in _words(text) if w not in STOP and len(w) > 3]
    counts = Counter(words)
    return [w for w, _ in counts.most_common(limit)]


def _sentences(text: str) -> list[str]:
    cleaned = _clean_line(text)
    chunks = re.split(r"(?<=[.!?।])\s+", cleaned)
    out: list[str] = []
    seen: set[str] = set()
    for c in chunks:
        line = _clean_line(c)
        if len(line) < 18:
            continue
        key = line.lower()
        if key in seen:
            continue
        if any(key in prev or prev in key for prev in seen):
            continue
        seen.add(key)
        out.append(line)
    return out


class MockAIProvider(AIProvider):
    def segment_topics(
        self,
        title: str,
        segments: list[dict],
        duration: float,
        description_chapters: list[dict] | None = None,
    ) -> list[dict]:
        if duration <= 0 and segments:
            duration = max(float(s.get("end_seconds", 0)) for s in segments) or 1200
        if duration <= 0:
            duration = 1200

        def _window_segments(start: float, end: float) -> list[dict]:
            out = []
            for s in segments:
                mid = (float(s.get("start_seconds", 0)) + float(s.get("end_seconds", 0))) / 2
                if start <= mid <= end:
                    out.append(s)
            return out

        # Prefer YouTube description chapters when present
        chapters = description_chapters or []
        if len(chapters) >= 2:
            topics = []
            for i, ch in enumerate(chapters):
                start = float(ch.get("start_seconds") or 0)
                end = (
                    float(chapters[i + 1]["start_seconds"])
                    if i + 1 < len(chapters)
                    else duration
                )
                win = _window_segments(start, end)
                text = _segment_text(segments, start, end)
                topics.append(
                    {
                        "title": str(ch.get("title") or f"Section {i + 1}")[:80],
                        "summary": (text[:220] + ("…" if len(text) > 220 else "")) if text else str(ch.get("title") or ""),
                        "start_seconds": start,
                        "end_seconds": end,
                        "order_index": i,
                        "_text": text,
                        "_segments": win,
                    }
                )
            return topics

        # Else build topics from caption context
        n = 4 if duration >= 600 else 3 if duration >= 240 else 2
        chunk = duration / n
        topics = []
        for i in range(n):
            start = round(i * chunk, 1)
            end = round(duration if i == n - 1 else (i + 1) * chunk, 1)
            win = _window_segments(start, end)
            text = _segment_text(segments, start, end)
            phrases = _key_phrases(text, 4)
            if phrases:
                topic_title = " ".join(w.capitalize() for w in phrases[:3])
            else:
                words = [w for w in title.replace("-", " ").split() if len(w) > 3][:3]
                topic_title = " ".join(words) or f"Section {i + 1}"
            summary = text[:220] + ("…" if len(text) > 220 else "") if text else topic_title
            topics.append(
                {
                    "title": topic_title[:80],
                    "summary": summary,
                    "start_seconds": start,
                    "end_seconds": end,
                    "order_index": i,
                    "_text": text,
                    "_segments": win,
                }
            )
        return topics

    def generate_summary(self, title: str, topics: list[dict], segments: list[dict]) -> dict:
        # Prefer distinct caption lines over noisy joined prose
        bullets = _caption_bullets(segments, 0, 10**9, limit=8)
        takeaways = bullets[:5] or _sentences(" ".join(bullets))[:4] or [title]
        overview = takeaways[0] if takeaways else title
        concepts = [t["title"] for t in topics if t.get("title")]
        return {
            "overview": overview[:400],
            "key_takeaways": takeaways,
            "concepts": concepts[:8],
            "conclusions": takeaways[-2:] if len(takeaways) >= 2 else takeaways[-1:],
            "topic_summaries": [
                {
                    "topic": t["title"],
                    "summary": _clean_line(t.get("summary") or "")[:180] or t["title"],
                }
                for t in topics
            ],
        }

    def generate_notes(self, title: str, topics: list[dict]) -> list[dict]:
        # Notes = line-by-line caption points from each topic window
        notes = []
        for t in topics:
            # Prefer bullets already attached when available via _segments
            segs = t.get("_segments")
            if isinstance(segs, list) and segs:
                bullets = _caption_bullets(segs, 0, 10**9, limit=16)
            else:
                text = (t.get("_text") or t.get("summary") or "").strip()
                # Split stored text back into short caption-like lines
                raw_parts = re.split(r"(?<=[.!?।])\s+|(?<=[,;])\s+", text)
                bullets = []
                seen: set[str] = set()
                for p in raw_parts:
                    line = _clean_line(p)
                    if len(line) < 3:
                        continue
                    key = line.lower()
                    if key in seen:
                        continue
                    seen.add(key)
                    bullets.append(line)
                    if len(bullets) >= 14:
                        break
                if not bullets and text:
                    bullets = [_clean_line(text)[:240]]
            body = "\n".join(f"• {b}" for b in bullets) if bullets else t["title"]
            notes.append(
                {
                    "topic_title": t["title"],
                    "title": t["title"],
                    "content": body,
                }
            )
        return notes

    def generate_quizzes(self, title: str, topics: list[dict], difficulty: str = "medium") -> list[dict]:
        quizzes = []
        for i, t in enumerate(topics):
            text = t.get("_text") or t.get("summary") or ""
            phrases = _key_phrases(text, 8)
            sentences = _sentences(text)
            seed = f"{title}:{t['title']}:{difficulty}:{text[:40]}"

            if i % 3 == 2:
                claim = sentences[0] if sentences else f"{t['title']} is discussed in this video."
                # Claim is taken from transcript → True is correct
                questions = [
                    {
                        "question_type": "true_false",
                        "prompt": f"True or False: {claim[:160]}",
                        "explanation": "This statement comes from the video transcript for this section.",
                        "difficulty": difficulty,
                        "options": [
                            {"label": "A", "text": "True", "is_correct": True},
                            {"label": "B", "text": "False", "is_correct": False},
                        ],
                    }
                ]
            else:
                focus = phrases[0].capitalize() if phrases else t["title"]
                correct = f"It focuses on {focus} as explained in this section."
                wrongs = [
                    f"It mainly covers an unrelated topic outside this section.",
                    f"It only lists homework with no explanation of {focus}.",
                    f"It skips {focus} entirely.",
                ]
                # shuffle-ish via stable pick of correct label
                labels = ["A", "B", "C", "D"]
                correct_label = _stable_pick(seed, labels)
                option_map = {}
                wi = 0
                for lbl in labels:
                    if lbl == correct_label:
                        option_map[lbl] = correct
                    else:
                        option_map[lbl] = wrongs[wi % len(wrongs)]
                        wi += 1
                questions = [
                    {
                        "question_type": "multiple_choice",
                        "prompt": (
                            f"Based on the transcript for “{t['title']}”, "
                            f"which statement is most accurate?"
                        ),
                        "explanation": (
                            f"From the captions: {sentences[0][:180]}"
                            if sentences
                            else f"This section emphasizes {focus}."
                        ),
                        "difficulty": difficulty,
                        "options": [
                            {"label": lbl, "text": option_map[lbl], "is_correct": lbl == correct_label}
                            for lbl in labels
                        ],
                    }
                ]

            quizzes.append(
                {
                    "title": f"Checkpoint: {t['title']}",
                    "trigger_seconds": float(t["end_seconds"]),
                    "topic_title": t["title"],
                    "questions": questions,
                }
            )
        return quizzes

    def evaluate_short_answer(self, prompt: str, expected_concepts: list[str], answer: str) -> dict:
        answer_l = (answer or "").lower()
        hits = [c for c in expected_concepts if c.lower() in answer_l]
        correct = len(hits) >= max(1, len(expected_concepts) // 2)
        return {
            "is_correct": correct,
            "matched_concepts": hits,
            "explanation": "Your answer matched key concepts." if correct else "Review the topic and try again.",
        }

    def generate_insights(self, metrics: dict[str, Any]) -> list[dict]:
        insights: list[dict] = []
        weak = metrics.get("weak_topics") or []
        for item in weak[:5]:
            insights.append(
                {
                    "type": "topic_weakness",
                    "message": (
                        f"{item['pct']}% of students struggled with “{item['topic']}” "
                        f"({item['incorrect']} incorrect of {item['attempted']} attempts)."
                    ),
                    "evidence": item,
                }
            )
        skipped = metrics.get("high_skip_students") or []
        if skipped:
            insights.append(
                {
                    "type": "skip_pattern",
                    "message": f"{len(skipped)} students have repeatedly skipped quizzes in the selected period.",
                    "evidence": {"student_ids": skipped},
                }
            )
        class_cmp = metrics.get("class_comparison")
        if class_cmp:
            insights.append(
                {
                    "type": "class_comparison",
                    "message": (
                        f"{class_cmp['higher']} has a higher average quiz score "
                        f"({class_cmp['higher_score']}%) than {class_cmp['lower']} "
                        f"({class_cmp['lower_score']}%)."
                    ),
                    "evidence": class_cmp,
                }
            )
        inactive = metrics.get("inactive_count") or 0
        if inactive:
            insights.append(
                {
                    "type": "engagement",
                    "message": f"{inactive} students show low recent learning engagement and may need follow-up.",
                    "evidence": {"inactive_count": inactive},
                }
            )
        if not insights:
            insights.append(
                {
                    "type": "healthy",
                    "message": "No critical learning gaps detected for the selected period.",
                    "evidence": metrics,
                }
            )
        return insights
