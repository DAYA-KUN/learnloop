from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.analytics import LearningSession, PlaybackEvent, StudentResponse
from app.models.learning import Question, QuestionOption
from app.models.user import User
from app.models.video import Video
from app.schemas.common import AnswerSubmit, SessionStart, SessionUpdate
from app.services.analytics import student_metrics

router = APIRouter(prefix="/learning", tags=["learning"])


@router.post("/sessions/start")
def start_session(
    payload: SessionStart,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    video = db.get(Video, payload.video_id)
    if not video or video.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Video not found")
    session = LearningSession(
        institution_id=user.institution_id,
        student_id=user.id,
        video_id=video.id,
    )
    db.add(session)
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()
    db.refresh(session)
    return {"session_id": session.id, "started_at": session.started_at}


@router.patch("/sessions/{session_id}")
def update_session(
    session_id: int,
    payload: SessionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    session = db.get(LearningSession, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    if payload.watch_seconds is not None:
        session.watch_seconds = payload.watch_seconds
    if payload.completed is not None:
        session.completed = payload.completed
        if payload.completed:
            session.ended_at = datetime.now(timezone.utc)
    if payload.event_type:
        db.add(
            PlaybackEvent(
                session_id=session.id,
                event_type=payload.event_type,
                video_position=payload.video_position or 0,
            )
        )
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.add(session)
    db.commit()
    return {"ok": True}


@router.post("/answers")
def submit_answer(
    payload: AnswerSubmit,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    question = db.get(Question, payload.question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    prior = (
        db.query(StudentResponse)
        .filter(
            StudentResponse.student_id == user.id,
            StudentResponse.question_id == question.id,
            StudentResponse.was_skipped.is_(False),
        )
        .count()
    )
    attempt_number = prior + 1

    if payload.was_skipped:
        response = StudentResponse(
            institution_id=user.institution_id,
            student_id=user.id,
            question_id=question.id,
            session_id=payload.session_id,
            was_skipped=True,
            attempt_number=attempt_number,
            retry_scheduled_at=datetime.now(timezone.utc) + timedelta(seconds=180),
        )
        db.add(response)
        if payload.session_id:
            session = db.get(LearningSession, payload.session_id)
            if session and session.student_id == user.id:
                session.questions_skipped += 1
                db.add(session)
        db.commit()
        return {
            "was_skipped": True,
            "reveal_answer": False,
            "attempt_number": attempt_number,
            "retry_after_seconds": 180,
            "message": "Question scheduled for retry after continued playback.",
        }

    options = db.query(QuestionOption).filter(QuestionOption.question_id == question.id).all()
    correct_option = next((o for o in options if o.is_correct), None)
    is_correct = False
    if payload.selected_option_id is not None:
        chosen = db.get(QuestionOption, payload.selected_option_id)
        if not chosen or chosen.question_id != question.id:
            raise HTTPException(status_code=400, detail="Invalid option")
        is_correct = bool(chosen.is_correct)
    elif payload.free_text_answer:
        expected = (correct_option.text if correct_option else "").lower().split()
        answer_l = payload.free_text_answer.lower()
        hits = sum(1 for w in expected if len(w) > 3 and w in answer_l)
        is_correct = hits >= max(1, len([w for w in expected if len(w) > 3]) // 2)

    response = StudentResponse(
        institution_id=user.institution_id,
        student_id=user.id,
        question_id=question.id,
        session_id=payload.session_id,
        selected_option_id=payload.selected_option_id,
        free_text_answer=payload.free_text_answer,
        is_correct=is_correct,
        was_skipped=False,
        attempt_number=attempt_number,
    )
    db.add(response)
    if payload.session_id:
        session = db.get(LearningSession, payload.session_id)
        if session and session.student_id == user.id:
            # Count each try; only increment "correct" once when they get it right
            session.questions_attempted += 1
            if is_correct:
                session.questions_correct += 1
            db.add(session)
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()

    # Never reveal the correct option until the student answers correctly
    if is_correct:
        return {
            "was_skipped": False,
            "is_correct": True,
            "reveal_answer": True,
            "attempt_number": attempt_number,
            "explanation": question.explanation,
            "correct_option_id": correct_option.id if correct_option else None,
            "correct_option_label": correct_option.label if correct_option else None,
            "correct_option_text": correct_option.text if correct_option else None,
            "message": "Great work! You can continue watching.",
            "can_continue": True,
        }

    return {
        "was_skipped": False,
        "is_correct": False,
        "reveal_answer": False,
        "attempt_number": attempt_number,
        "explanation": None,
        "correct_option_id": None,
        "correct_option_label": None,
        "correct_option_text": None,
        "message": "Not correct — try another option. The right answer is not shown yet.",
        "can_continue": False,
    }


@router.get("/profile/me")
def my_learning_profile(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    m = student_metrics(db, user)
    sessions = (
        db.query(LearningSession)
        .filter(LearningSession.student_id == user.id)
        .order_by(LearningSession.started_at.desc())
        .limit(30)
        .all()
    )
    responses = db.query(StudentResponse).filter(StudentResponse.student_id == user.id).all()
    skipped = sum(1 for r in responses if r.was_skipped)

    # Simple streak: consecutive days with a session ending today backwards
    days = sorted({s.started_at.date() for s in sessions}, reverse=True)
    streak = 0
    today = datetime.now(timezone.utc).date()
    for i, d in enumerate(days):
        expected = today - timedelta(days=i)
        if d == expected:
            streak += 1
        else:
            break

    return {
        "totals": {
            "videos_watched": len({s.video_id for s in sessions}),
            "total_learning_seconds": m["total_learning_seconds"],
            "videos_completed": m["videos_completed"],
            "questions_attempted": m["questions_attempted"],
            "quiz_accuracy": m["quiz_accuracy"],
            "skipped_questions": skipped,
            "learning_streak_days": streak,
            "engagement_score": m["engagement_score"],
            "status": m["status"],
        },
        "recent_activity": [
            {
                "session_id": s.id,
                "video_id": s.video_id,
                "started_at": s.started_at,
                "watch_seconds": s.watch_seconds,
                "completed": s.completed,
                "accuracy": round(s.questions_correct / s.questions_attempted * 100, 1)
                if s.questions_attempted
                else None,
            }
            for s in sessions
        ],
    }
