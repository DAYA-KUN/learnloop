import csv
import io

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.user import User, UserRole
from app.services.analytics import teacher_overview, topic_performance

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/teacher/overview")
def overview(
    range: str = "7d",
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    data = teacher_overview(db, user.institution_id, user, range_key=range)
    data["data_note"] = "Metrics combine live recorded learning events. Seeded demo activity is labeled in docs."
    return data


@router.get("/topics")
def topics(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    return topic_performance(db, user.institution_id)


@router.get("/export/topic-csv")
def export_topics(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    rows = topic_performance(db, user.institution_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Topic", "Attempted", "Correct", "Incorrect", "Accuracy", "Level"])
    for r in rows:
        writer.writerow([r["title"], r["attempted"], r["correct"], r["incorrect"], r["accuracy"], r["level"]])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=topic-performance.csv"},
    )
