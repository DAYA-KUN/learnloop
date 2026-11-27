import csv
import io
import secrets
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.security import hash_password
from app.models.analytics import LearningSession, StudentResponse
from app.models.class_models import Class, ClassMembership
from app.models.learning import Question, Topic
from app.models.user import User, UserRole
from app.models.video import Video
from app.schemas.common import BulkImportRequest, InviteStudentRequest, StudentOut
from app.services.analytics import student_metrics

router = APIRouter(prefix="/students", tags=["students"])


def _student_out(db: Session, student: User) -> StudentOut:
    classes = (
        db.query(Class)
        .join(ClassMembership, ClassMembership.class_id == Class.id)
        .filter(ClassMembership.user_id == student.id, ClassMembership.role_in_class == "student")
        .all()
    )
    m = student_metrics(db, student)
    return StudentOut(
        id=student.id,
        email=student.email,
        full_name=student.full_name,
        student_code=student.student_code,
        last_active_at=student.last_active_at,
        is_active=student.is_active,
        class_names=[c.name for c in classes],
        total_learning_seconds=m["total_learning_seconds"],
        videos_completed=m["videos_completed"],
        quiz_accuracy=m["quiz_accuracy"],
        engagement_score=m["engagement_score"],
        status=m["status"],
    )


@router.get("", response_model=list[StudentOut])
def list_students(
    q: str | None = None,
    status_filter: str | None = None,
    class_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    query = db.query(User).filter(User.institution_id == user.institution_id, User.role == UserRole.student)
    if q:
        like = f"%{q}%"
        query = query.filter((User.full_name.ilike(like)) | (User.email.ilike(like)) | (User.student_code.ilike(like)))
    students = query.order_by(User.full_name).all()
    if class_id:
        member_ids = {
            m.user_id
            for m in db.query(ClassMembership).filter(
                ClassMembership.class_id == class_id, ClassMembership.role_in_class == "student"
            )
        }
        students = [s for s in students if s.id in member_ids]
    out = [_student_out(db, s) for s in students]
    if status_filter:
        out = [s for s in out if s.status == status_filter]
    return out


@router.post("/invite", response_model=StudentOut)
def invite_student(
    payload: InviteStudentRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already exists")
    password = payload.password or f"Welcome{secrets.token_hex(2)}!"
    code = f"STU-{secrets.randbelow(9000) + 1000}"
    student = User(
        institution_id=user.institution_id,
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(password),
        role=UserRole.student,
        student_code=code,
    )
    db.add(student)
    db.flush()
    if payload.class_id:
        klass = db.get(Class, payload.class_id)
        if not klass or klass.institution_id != user.institution_id:
            raise HTTPException(status_code=404, detail="Class not found")
        db.add(ClassMembership(class_id=klass.id, user_id=student.id, role_in_class="student"))
    db.commit()
    db.refresh(student)
    return _student_out(db, student)


@router.post("/bulk-import")
def bulk_import(
    payload: BulkImportRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    klass = db.get(Class, payload.class_id)
    if not klass or klass.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Class not found")
    created = 0
    skipped = 0
    for row in payload.rows:
        email = (row.get("email") or "").strip().lower()
        name = (row.get("full_name") or row.get("name") or "").strip()
        if not email or not name:
            skipped += 1
            continue
        if db.query(User).filter(User.email == email).first():
            skipped += 1
            continue
        student = User(
            institution_id=user.institution_id,
            email=email,
            full_name=name,
            hashed_password=hash_password("password123"),
            role=UserRole.student,
            student_code=f"STU-{secrets.randbelow(9000) + 1000}",
        )
        db.add(student)
        db.flush()
        db.add(ClassMembership(class_id=klass.id, user_id=student.id, role_in_class="student"))
        created += 1
    db.commit()
    return {"created": created, "skipped": skipped}


@router.get("/export/csv")
def export_students_csv(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    students = list_students(db=db, user=user)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Name", "Email", "Student ID", "Classes", "Learning Hours", "Videos Completed", "Quiz Accuracy", "Status"]
    )
    for s in students:
        writer.writerow(
            [
                s.full_name,
                s.email,
                s.student_code,
                "; ".join(s.class_names),
                round(s.total_learning_seconds / 3600, 2),
                s.videos_completed,
                s.quiz_accuracy,
                s.status,
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=students.csv"},
    )


@router.get("/{student_id}")
def student_detail(
    student_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher, UserRole.student)),
):
    student = db.get(User, student_id)
    if not student or student.institution_id != user.institution_id or student.role != UserRole.student:
        raise HTTPException(status_code=404, detail="Student not found")
    if user.role == UserRole.student and user.id != student_id:
        raise HTTPException(status_code=403, detail="Cannot view other students")

    base = _student_out(db, student)
    m = student_metrics(db, student)
    sessions = db.query(LearningSession).filter(LearningSession.student_id == student.id).all()
    responses = db.query(StudentResponse).filter(StudentResponse.student_id == student.id).all()

    topic_map: dict[str, dict] = {}
    for r in responses:
        if r.was_skipped:
            continue
        q = db.get(Question, r.question_id)
        if not q or not q.topic_id:
            continue
        topic = db.get(Topic, q.topic_id)
        if not topic:
            continue
        bucket = topic_map.setdefault(topic.title, {"topic": topic.title, "correct": 0, "attempted": 0})
        bucket["attempted"] += 1
        if r.is_correct:
            bucket["correct"] += 1

    topic_perf = []
    for item in topic_map.values():
        acc = item["correct"] / item["attempted"] * 100 if item["attempted"] else 0
        level = "strong" if acc >= 80 else "average" if acc >= 60 else "needs_revision"
        topic_perf.append({**item, "accuracy": round(acc, 1), "level": level})

    attention = []
    if base.status in ("Needs Attention", "Inactive"):
        attention.append("Low recent learning engagement based on activity timestamps.")
    if m["questions_skipped"] >= 3:
        attention.append("Repeatedly skipped quizzes.")
    if m["quiz_accuracy"] is not None and m["quiz_accuracy"] < 55:
        attention.append("Low quiz accuracy.")
    abandoned = sum(1 for s in sessions if not s.completed and s.watch_seconds < 300)
    if abandoned >= 2:
        attention.append("Multiple short/abandoned video sessions.")

    watches_by_video: dict[int, dict] = {}
    for s in sessions:
        bucket = watches_by_video.setdefault(
            s.video_id,
            {
                "video_id": s.video_id,
                "sessions": 0,
                "total_watch_seconds": 0.0,
                "completed_sessions": 0,
                "questions_attempted": 0,
                "questions_correct": 0,
            },
        )
        bucket["sessions"] += 1
        bucket["total_watch_seconds"] += float(s.watch_seconds or 0)
        bucket["questions_attempted"] += int(s.questions_attempted or 0)
        bucket["questions_correct"] += int(s.questions_correct or 0)
        if s.completed:
            bucket["completed_sessions"] += 1

    video_rows = []
    for vid, bucket in watches_by_video.items():
        video = db.get(Video, vid)
        video_rows.append(
            {
                **bucket,
                "title": video.title if video else f"Video #{vid}",
                "url": video.url if video else None,
                "watch_count": bucket["sessions"],
                "accuracy": round(
                    bucket["questions_correct"] / bucket["questions_attempted"] * 100, 1
                )
                if bucket["questions_attempted"]
                else None,
            }
        )
    video_rows.sort(key=lambda x: x["sessions"], reverse=True)

    by_question: dict[int, list] = defaultdict(list)
    for r in responses:
        if r.was_skipped:
            continue
        by_question[r.question_id].append(r)

    attempt_rows = []
    first_attempt_wrongs = []
    for qid, tries in by_question.items():
        tries_sorted = sorted(tries, key=lambda x: (x.attempt_number or 1, str(x.answered_at or "")))
        q = db.get(Question, qid)
        first = tries_sorted[0]
        ever_correct = any(t.is_correct for t in tries_sorted)
        row = {
            "question_id": qid,
            "prompt": (q.prompt[:160] if q else f"Question #{qid}"),
            "attempts": len(tries_sorted),
            "first_correct": bool(first.is_correct),
            "eventually_correct": ever_correct,
            "attempt_history": [
                {
                    "attempt_number": t.attempt_number or 1,
                    "is_correct": t.is_correct,
                    "answered_at": t.answered_at,
                    "session_id": t.session_id,
                }
                for t in tries_sorted
            ],
        }
        attempt_rows.append(row)
        if first.is_correct is False:
            first_attempt_wrongs.append(row)
    attempt_rows.sort(key=lambda x: x["attempts"], reverse=True)

    return {
        "profile": base,
        "learning_activity": {
            "videos_watched": len(watches_by_video),
            "total_sessions": len(sessions),
            "total_time_seconds": m["total_learning_seconds"],
            "average_session_seconds": round(
                m["total_learning_seconds"] / len(sessions), 1
            )
            if sessions
            else 0,
            "completed_videos": m["videos_completed"],
            "incomplete_videos": max(0, len(sessions) - m["videos_completed"]),
        },
        "quiz_performance": {
            "attempted": m["questions_attempted"],
            "correct": m["questions_correct"],
            "incorrect": m["questions_incorrect"],
            "skipped": m["questions_skipped"],
            "average_score": m["quiz_accuracy"],
            "unique_questions": len(by_question),
            "first_attempt_wrong_count": len(first_attempt_wrongs),
        },
        "topic_performance": topic_perf,
        "attention_insights": attention,
        "video_watch_stats": video_rows,
        "question_attempts": attempt_rows[:50],
        "first_attempt_wrongs": first_attempt_wrongs[:30],
        "recent_sessions": [
            {
                "id": s.id,
                "video_id": s.video_id,
                "started_at": s.started_at,
                "watch_seconds": s.watch_seconds,
                "completed": s.completed,
                "questions_correct": s.questions_correct,
                "questions_attempted": s.questions_attempted,
            }
            for s in sorted(sessions, key=lambda x: x.started_at, reverse=True)[:20]
        ],
    }
