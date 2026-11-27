from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.analytics import LearningSession, StudentResponse
from app.models.class_models import Class, ClassMembership
from app.models.learning import Question, Topic
from app.models.user import User, UserRole
from app.services.ai import get_ai_provider


def resolve_range(range_key: str, start: datetime | None = None, end: datetime | None = None):
    now = datetime.now(timezone.utc)
    if range_key == "today":
        start_dt = now.replace(hour=0, minute=0, second=0, microsecond=0)
        return start_dt, now
    if range_key == "30d":
        return now - timedelta(days=30), now
    if range_key == "custom" and start and end:
        return start, end
    return now - timedelta(days=7), now


def engagement_status(last_active: datetime | None, accuracy: float | None, skip_rate: float) -> str:
    now = datetime.now(timezone.utc)
    if not last_active:
        return "Inactive"
    # Normalize naive datetimes from SQLite
    if last_active.tzinfo is None:
        last_active = last_active.replace(tzinfo=timezone.utc)
    days = (now - last_active).days
    if days > 14:
        return "Inactive"
    if (accuracy is not None and accuracy < 0.55) or skip_rate > 0.35 or days > 7:
        return "Needs Attention"
    if days <= 2 and (accuracy or 0) >= 0.75:
        return "Highly Active"
    return "Active"


def student_metrics(db: Session, student: User) -> dict:
    sessions = db.query(LearningSession).filter(LearningSession.student_id == student.id).all()
    responses = db.query(StudentResponse).filter(StudentResponse.student_id == student.id).all()
    total_seconds = sum(s.watch_seconds for s in sessions)
    completed = sum(1 for s in sessions if s.completed)
    attempted = [r for r in responses if not r.was_skipped]
    correct = [r for r in attempted if r.is_correct]
    skipped = [r for r in responses if r.was_skipped]
    accuracy = (len(correct) / len(attempted)) if attempted else None
    skip_rate = (len(skipped) / len(responses)) if responses else 0
    engagement = 0.0
    if total_seconds:
        engagement += min(40, total_seconds / 60)
    if accuracy is not None:
        engagement += accuracy * 40
    engagement += max(0, 20 - skip_rate * 20)
    return {
        "total_learning_seconds": total_seconds,
        "videos_completed": completed,
        "quiz_accuracy": round(accuracy * 100, 1) if accuracy is not None else None,
        "engagement_score": round(min(100, engagement), 1),
        "status": engagement_status(student.last_active_at, accuracy, skip_rate),
        "questions_attempted": len(attempted),
        "questions_correct": len(correct),
        "questions_incorrect": len(attempted) - len(correct),
        "questions_skipped": len(skipped),
    }


def teacher_overview(db: Session, institution_id: int, teacher: User, range_key: str = "7d") -> dict:
    start, end = resolve_range(range_key)
    class_ids = [
        m.class_id
        for m in db.query(ClassMembership).filter(
            ClassMembership.user_id == teacher.id,
            ClassMembership.role_in_class.in_(["teacher", "owner"]),
        ).all()
    ]
    # Admins / teachers without memberships see all institution classes
    if not class_ids or teacher.role == UserRole.admin:
        class_ids = [c.id for c in db.query(Class).filter(Class.institution_id == institution_id).all()]

    student_ids = {
        m.user_id
        for m in db.query(ClassMembership)
        .filter(ClassMembership.class_id.in_(class_ids or [-1]), ClassMembership.role_in_class == "student")
        .all()
    }
    students = db.query(User).filter(User.id.in_(student_ids or [-1])).all() if student_ids else []

    sessions = (
        db.query(LearningSession)
        .filter(
            LearningSession.institution_id == institution_id,
            LearningSession.student_id.in_(student_ids or [-1]),
            LearningSession.started_at >= start,
            LearningSession.started_at <= end,
        )
        .all()
    )
    responses = (
        db.query(StudentResponse)
        .filter(
            StudentResponse.institution_id == institution_id,
            StudentResponse.student_id.in_(student_ids or [-1]),
            StudentResponse.answered_at >= start,
            StudentResponse.answered_at <= end,
        )
        .all()
    )

    active_ids = {s.student_id for s in sessions}
    metrics_list = [student_metrics(db, s) for s in students]
    needing = [m for m in metrics_list if m["status"] in ("Needs Attention", "Inactive")]
    attempted = [r for r in responses if not r.was_skipped]
    correct = [r for r in attempted if r.is_correct]
    avg_score = (len(correct) / len(attempted) * 100) if attempted else 0

    # Activity series (by day)
    day_map: dict[str, float] = {}
    for s in sessions:
        key = s.started_at.date().isoformat()
        day_map[key] = day_map.get(key, 0) + s.watch_seconds / 3600

    topic_stats = topic_performance(db, institution_id, student_ids)
    weak = [
        {
            "topic": t["title"],
            "pct": round(100 - t["accuracy"], 1),
            "incorrect": t["incorrect"],
            "attempted": t["attempted"],
        }
        for t in topic_stats
        if t["attempted"] >= 3 and t["accuracy"] < 70
    ]

    high_skip = []
    for s in students:
        m = student_metrics(db, s)
        if m["questions_skipped"] >= 3:
            high_skip.append(s.id)

    class_scores = []
    for cid in class_ids:
        klass = db.get(Class, cid)
        if not klass:
            continue
        sid = {
            m.user_id
            for m in db.query(ClassMembership).filter(
                ClassMembership.class_id == cid, ClassMembership.role_in_class == "student"
            )
        }
        resp = [r for r in responses if r.student_id in sid and not r.was_skipped]
        corr = [r for r in resp if r.is_correct]
        score = (len(corr) / len(resp) * 100) if resp else 0
        class_scores.append({"name": klass.name, "score": round(score, 1)})
    class_scores.sort(key=lambda x: x["score"], reverse=True)
    class_comparison = None
    if len(class_scores) >= 2:
        class_comparison = {
            "higher": class_scores[0]["name"],
            "higher_score": class_scores[0]["score"],
            "lower": class_scores[-1]["name"],
            "lower_score": class_scores[-1]["score"],
        }

    insights = get_ai_provider().generate_insights(
        {
            "weak_topics": weak,
            "high_skip_students": high_skip,
            "class_comparison": class_comparison,
            "inactive_count": len([m for m in metrics_list if m["status"] == "Inactive"]),
        }
    )

    return {
        "totals": {
            "total_students": len(students),
            "active_students": len(active_ids),
            "inactive_students": max(0, len(students) - len(active_ids)),
            "total_videos_watched": len(sessions),
            "total_learning_hours": round(sum(s.watch_seconds for s in sessions) / 3600, 2),
            "average_quiz_score": round(avg_score, 1),
            "students_needing_attention": len(needing),
            "overall_engagement": round(
                sum(m["engagement_score"] for m in metrics_list) / len(metrics_list), 1
            )
            if metrics_list
            else 0,
        },
        "activity_over_time": [{"date": k, "hours": round(v, 2)} for k, v in sorted(day_map.items())],
        "class_performance": class_scores,
        "topic_performance": topic_stats,
        "insights": insights,
        "is_demo_mixed": False,
        "range": {"start": start.isoformat(), "end": end.isoformat()},
    }


def topic_performance(db: Session, institution_id: int, student_ids: set[int] | None = None) -> list[dict]:
    topics = db.query(Topic).all()
    result = []
    for topic in topics:
        qids = [q.id for q in db.query(Question).filter(Question.topic_id == topic.id).all()]
        if not qids:
            continue
        resp_q = db.query(StudentResponse).filter(
            StudentResponse.question_id.in_(qids),
            StudentResponse.institution_id == institution_id,
            StudentResponse.was_skipped.is_(False),
        )
        if student_ids is not None:
            resp_q = resp_q.filter(StudentResponse.student_id.in_(student_ids or [-1]))
        responses = resp_q.all()
        if not responses:
            continue
        correct = sum(1 for r in responses if r.is_correct)
        attempted = len(responses)
        accuracy = correct / attempted * 100
        level = "strong" if accuracy >= 80 else "moderate" if accuracy >= 60 else "weak"
        result.append(
            {
                "topic_id": topic.id,
                "title": topic.title,
                "attempted": attempted,
                "correct": correct,
                "incorrect": attempted - correct,
                "accuracy": round(accuracy, 1),
                "students_needing_revision": attempted - correct,
                "level": level,
            }
        )
    result.sort(key=lambda x: x["accuracy"])
    return result
