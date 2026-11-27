from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.routers import admin, analytics, auth, classes, learning, students, videos
from app.services.seed import seed_demo_data

settings = get_settings()

app = FastAPI(title=settings.app_name, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list
    + [
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "https://www.youtube.com",
        "https://youtube.com",
        "https://www.udemy.com",
        "https://udemy.com",
    ],
    allow_origin_regex=r"chrome-extension://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(classes.router, prefix="/api")
app.include_router(students.router, prefix="/api")
app.include_router(videos.router, prefix="/api")
app.include_router(learning.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(admin.router, prefix="/api")


def _migrate_sqlite_columns() -> None:
    """Add columns introduced after initial create_all (SQLite has no ALTER via ORM)."""
    if not str(settings.database_url).startswith("sqlite"):
        return
    from sqlalchemy import text

    with engine.begin() as conn:
        quiz_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(quizzes)")).fetchall()}
        if "source" not in quiz_cols:
            conn.execute(text("ALTER TABLE quizzes ADD COLUMN source VARCHAR(50) DEFAULT 'ai'"))
        resp_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(student_responses)")).fetchall()
        }
        if "attempt_number" not in resp_cols:
            conn.execute(
                text("ALTER TABLE student_responses ADD COLUMN attempt_number INTEGER DEFAULT 1")
            )


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_columns()
    if settings.demo_mode:
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name, "ai_provider": settings.ai_provider}
