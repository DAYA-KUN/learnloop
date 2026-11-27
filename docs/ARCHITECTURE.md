# LearnLoop Architecture

## Monorepo layout

```
apps/
  api/         FastAPI + SQLAlchemy + SQLite/Postgres
  web/         Next.js teacher / admin / student dashboard
  extension/   Chrome Manifest V3 (React popup/sidepanel + content scripts)
```

## Tenancy & RBAC

- Every user belongs to one `institution_id`.
- API dependencies enforce JWT auth and role checks (`admin`, `teacher`, `student`).
- Queries are scoped by institution so tenants cannot read each other's data.

## AI provider layer

`app/services/ai/base.py` defines an interchangeable provider interface:

- `MockAIProvider` — deterministic local MVP (default)
- `OpenAIProvider` — optional when `AI_PROVIDER=openai` and `OPENAI_API_KEY` are set

Used for topic segmentation, summaries, notes, quizzes, and insight generation.

## Core learning flow

1. Extension detects YouTube video ID.
2. Fetches authorized caption tracks when available (no DRM bypass).
3. API processes captions into transcript segments, topics, summary, notes, quizzes.
4. Content script monitors playback and pauses at checkpoints.
5. Answers / skips / sessions are persisted.
6. Teacher analytics aggregate responses into topic heatmaps and insights.

## Demo data

On API startup (`DEMO_MODE=true`), seeds LearnLoop Academy with admin/teacher/student accounts and realistic session/response history for dashboard charts.
