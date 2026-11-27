import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.learning import Note, Question, QuestionOption, Quiz, Summary, Topic, Transcript, TranscriptSegment
from app.models.user import User, UserRole
from app.models.video import Assignment, Video
from app.schemas.common import (
    AssignmentCreate,
    NoteUpdate,
    TeacherQuestionBulkCreate,
    TeacherQuestionCreate,
    VideoProcessRequest,
)
from app.services.video_pipeline import process_video_content

router = APIRouter(prefix="/videos", tags=["videos"])


def _resolve_teacher_video(
    db: Session,
    user: User,
    video_id: int | None,
    video_url: str | None,
    video_title: str | None,
) -> Video:
    from app.services.url_parse import parse_video_url

    if video_id:
        video = db.get(Video, video_id)
        if not video or video.institution_id != user.institution_id:
            raise HTTPException(status_code=404, detail="Video not found")
        return video
    if not video_url:
        raise HTTPException(status_code=400, detail="Provide video_id or video_url")
    try:
        parsed = parse_video_url(video_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    video = (
        db.query(Video)
        .filter(
            Video.institution_id == user.institution_id,
            Video.platform_video_id == parsed["platform_video_id"],
        )
        .first()
    )
    if video:
        return video
    video = Video(
        institution_id=user.institution_id,
        platform=parsed["platform"],
        platform_video_id=parsed["platform_video_id"],
        title=video_title or f"Scheduled · {parsed['platform_video_id']}",
        url=parsed["url"],
        duration_seconds=None,
        processing_status="pending",
    )
    db.add(video)
    db.flush()
    return video


def serialize_video(db: Session, video: Video, include_content: bool = True) -> dict:
    data = {
        "id": video.id,
        "institution_id": video.institution_id,
        "platform": video.platform,
        "platform_video_id": video.platform_video_id,
        "title": video.title,
        "channel": video.channel,
        "url": video.url,
        "duration_seconds": video.duration_seconds,
        "thumbnail_url": video.thumbnail_url,
        "processing_status": video.processing_status,
        "created_at": video.created_at,
    }
    if not include_content:
        return data

    topics = db.query(Topic).filter(Topic.video_id == video.id).order_by(Topic.order_index).all()
    summary = db.query(Summary).filter(Summary.video_id == video.id).first()
    notes = db.query(Note).filter(Note.video_id == video.id).all()
    transcript = db.query(Transcript).filter(Transcript.video_id == video.id).first()
    segments = []
    if transcript:
        segments = (
            db.query(TranscriptSegment)
            .filter(TranscriptSegment.transcript_id == transcript.id)
            .order_by(TranscriptSegment.start_seconds)
            .all()
        )
    quizzes = (
        db.query(Quiz)
        .options(joinedload(Quiz.questions).joinedload(Question.options))
        .filter(Quiz.video_id == video.id)
        .order_by(Quiz.trigger_seconds)
        .all()
    )

    data.update(
        {
            "topics": [
                {
                    "id": t.id,
                    "title": t.title,
                    "summary": t.summary,
                    "start_seconds": t.start_seconds,
                    "end_seconds": t.end_seconds,
                    "order_index": t.order_index,
                }
                for t in topics
            ],
            "summary": None
            if not summary
            else {
                "overview": summary.overview,
                "key_takeaways": json.loads(summary.key_takeaways_json or "[]"),
                "concepts": json.loads(summary.concepts_json or "[]"),
                "conclusions": json.loads(summary.conclusions_json or "[]"),
                "topic_summaries": json.loads(summary.topic_summaries_json or "[]"),
            },
            "notes": [
                {
                    "id": n.id,
                    "title": n.title,
                    "content": n.content,
                    "topic_id": n.topic_id,
                    "is_ai_generated": n.is_ai_generated,
                    "is_highlighted": n.is_highlighted,
                    "student_id": n.student_id,
                }
                for n in notes
            ],
            "transcript": {
                "id": transcript.id if transcript else None,
                "language": transcript.language if transcript else "en",
                "status": transcript.status if transcript else "missing",
                "source": getattr(transcript, "source", None) if transcript else None,
                "segments": [
                    {
                        "id": s.id,
                        "start_seconds": s.start_seconds,
                        "end_seconds": s.end_seconds,
                        "text": s.text,
                        "topic_id": s.topic_id,
                    }
                    for s in segments
                ],
            },
            "quizzes": [
                {
                    "id": qz.id,
                    "title": qz.title,
                    "trigger_seconds": qz.trigger_seconds,
                    "topic_id": qz.topic_id,
                    "source": getattr(qz, "source", "ai") or "ai",
                    "questions": [
                        {
                            "id": q.id,
                            "question_type": q.question_type,
                            "prompt": q.prompt,
                            "explanation": q.explanation,
                            "difficulty": q.difficulty,
                            "options": [
                                {"id": o.id, "label": o.label, "text": o.text}
                                for o in q.options
                            ],
                        }
                        for q in qz.questions
                    ],
                }
                for qz in quizzes
            ],
        }
    )
    return data


@router.get("")
def list_videos(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    videos = (
        db.query(Video)
        .filter(Video.institution_id == user.institution_id)
        .order_by(Video.created_at.desc())
        .all()
    )
    return [serialize_video(db, v, include_content=False) for v in videos]


@router.post("/process")
def process_video(
    payload: VideoProcessRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    existing = (
        db.query(Video)
        .filter(
            Video.institution_id == user.institution_id,
            Video.platform_video_id == payload.platform_video_id,
        )
        .first()
    )

    def needs_reprocess(video: Video | None) -> bool:
        if payload.force_reprocess:
            return True
        if not video or video.processing_status != "ready":
            return True
        # Never reuse content generated under a different video title
        if payload.title and video.title and payload.title.strip() != (video.title or "").strip():
            return True
        transcript = video.transcript
        if payload.caption_segments:
            # Fresh live captions always upgrade non-caption or thin caches
            if not transcript or getattr(transcript, "source", None) != "captions":
                return True
            existing_count = len(list(transcript.segments or []))
            live_count = len(payload.caption_segments)
            if live_count >= 6 and (existing_count < 6 or live_count > existing_count * 1.5):
                return True
            return False
        # No captions this round — do not keep old caption-based notes from a
        # wrong/stale harvest under this id unless title still matches AND we
        # already have caption transcript. Title-only caches can be reused.
        if transcript and getattr(transcript, "source", None) == "captions":
            return False
        if payload.title and video.title and payload.title.strip() == (video.title or "").strip():
            return False
        return True

    if existing and not needs_reprocess(existing):
        return serialize_video(db, existing)

    video = existing or Video(
        institution_id=user.institution_id,
        platform=payload.platform,
        platform_video_id=payload.platform_video_id,
        title=payload.title,
        channel=payload.channel,
        url=payload.url,
        duration_seconds=payload.duration_seconds,
        thumbnail_url=payload.thumbnail_url,
    )
    if existing:
        video.title = payload.title
        video.channel = payload.channel
        video.url = payload.url
        video.duration_seconds = payload.duration_seconds or video.duration_seconds
        video.thumbnail_url = payload.thumbnail_url
        video.platform = payload.platform or video.platform
    db.add(video)
    db.flush()
    try:
        process_video_content(
            db,
            video,
            caption_segments=payload.caption_segments,
            difficulty=payload.difficulty or "medium",
            content_language=payload.content_language or "auto",
            source_language=payload.source_language,
            description_chapters=payload.description_chapters,
        )
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Video processing failed: {exc}",
        ) from exc
    return serialize_video(db, video)


@router.get("/by-platform/{platform_video_id}")
def get_by_platform_id(
    platform_video_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    video = (
        db.query(Video)
        .filter(
            Video.institution_id == user.institution_id,
            Video.platform_video_id == platform_video_id,
        )
        .first()
    )
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    return serialize_video(db, video)


@router.post("/assignments")
def create_assignment(
    payload: AssignmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    video = db.get(Video, payload.video_id)
    if not video or video.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Video not found")
    assignment = Assignment(
        institution_id=user.institution_id,
        class_id=payload.class_id,
        video_id=payload.video_id,
        title=payload.title,
        instructions=payload.instructions,
        created_by_id=user.id,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return {
        "id": assignment.id,
        "title": assignment.title,
        "class_id": assignment.class_id,
        "video_id": assignment.video_id,
    }


@router.get("/assignments/list")
def list_assignments(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = (
        db.query(Assignment)
        .filter(Assignment.institution_id == user.institution_id)
        .order_by(Assignment.created_at.desc())
        .all()
    )
    return [
        {
            "id": a.id,
            "title": a.title,
            "class_id": a.class_id,
            "video_id": a.video_id,
            "instructions": a.instructions,
            "created_at": a.created_at,
        }
        for a in rows
    ]


@router.patch("/notes/{note_id}")
def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    note = db.get(Note, note_id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    video = db.get(Video, note.video_id)
    if not video or video.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Note not found")
    if payload.title is not None:
        note.title = payload.title
    if payload.content is not None:
        note.content = payload.content
    if payload.is_highlighted is not None:
        note.is_highlighted = payload.is_highlighted
    db.add(note)
    db.commit()
    return {"ok": True}


@router.post("/notes")
def add_personal_note(
    video_id: int,
    title: str,
    content: str,
    topic_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    video = db.get(Video, video_id)
    if not video or video.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Video not found")
    note = Note(
        video_id=video_id,
        student_id=user.id,
        topic_id=topic_id,
        title=title,
        content=content,
        is_ai_generated=False,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"id": note.id, "title": note.title, "content": note.content}


def _add_one_teacher_question(
    db: Session,
    video: Video,
    *,
    trigger_seconds: float,
    prompt: str,
    explanation: str | None,
    difficulty: str,
    question_type: str,
    options: list[dict],
    topic_id: int | None = None,
) -> dict:
    if not options or not any(o.get("is_correct") for o in options):
        raise HTTPException(status_code=400, detail="Provide options with at least one correct answer")
    quiz = Quiz(
        video_id=video.id,
        title=f"Teacher checkpoint @ {int(trigger_seconds)}s",
        trigger_seconds=float(trigger_seconds),
        topic_id=topic_id,
        source="teacher",
    )
    db.add(quiz)
    db.flush()
    question = Question(
        quiz_id=quiz.id,
        topic_id=topic_id,
        question_type=question_type,
        prompt=prompt,
        explanation=explanation,
        difficulty=difficulty,
        order_index=0,
    )
    db.add(question)
    db.flush()
    for opt in options:
        db.add(
            QuestionOption(
                question_id=question.id,
                label=str(opt.get("label") or "A"),
                text=str(opt.get("text") or ""),
                is_correct=bool(opt.get("is_correct")),
            )
        )
    return {"quiz_id": quiz.id, "question_id": question.id, "trigger_seconds": trigger_seconds}


@router.post("/teacher-questions")
def add_teacher_question(
    payload: TeacherQuestionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    """Schedule a teacher question by video id OR by pasting a YouTube/Udemy/Coursera URL."""
    video = _resolve_teacher_video(
        db, user, payload.video_id, payload.video_url, payload.video_title
    )
    created = _add_one_teacher_question(
        db,
        video,
        trigger_seconds=payload.trigger_seconds,
        prompt=payload.prompt,
        explanation=payload.explanation,
        difficulty=payload.difficulty,
        question_type=payload.question_type,
        options=payload.options,
        topic_id=payload.topic_id,
    )
    db.commit()
    return {
        **created,
        "video_id": video.id,
        "platform_video_id": video.platform_video_id,
        "source": "teacher",
        "ok": True,
    }


@router.post("/teacher-questions/bulk")
def add_teacher_questions_bulk(
    payload: TeacherQuestionBulkCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    """Upload a bank of questions (typically 10–20) for one video URL.

    Students receive a shuffled subset/order; each question keeps its trigger_seconds
    so it appears after the related topic time the teacher set.
    """
    if not payload.questions:
        raise HTTPException(status_code=400, detail="Provide at least one question")
    if len(payload.questions) > 40:
        raise HTTPException(status_code=400, detail="Maximum 40 questions per bulk upload")

    video = _resolve_teacher_video(
        db, user, payload.video_id, payload.video_url, payload.video_title
    )
    created = []
    for idx, item in enumerate(payload.questions):
        prompt = str(item.get("prompt") or "").strip()
        if not prompt:
            continue
        options = item.get("options") or []
        trigger = float(item.get("trigger_seconds") or ((idx + 1) * 120))
        created.append(
            _add_one_teacher_question(
                db,
                video,
                trigger_seconds=trigger,
                prompt=prompt,
                explanation=item.get("explanation"),
                difficulty=str(item.get("difficulty") or payload.difficulty),
                question_type=str(item.get("question_type") or "multiple_choice"),
                options=options,
                topic_id=item.get("topic_id"),
            )
        )
    if not created:
        raise HTTPException(status_code=400, detail="No valid questions in payload")
    db.commit()
    return {
        "ok": True,
        "video_id": video.id,
        "platform_video_id": video.platform_video_id,
        "created_count": len(created),
        "items": created,
    }


@router.get("/{video_id}")
def get_video(
    video_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    video = db.get(Video, video_id)
    if not video or video.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Video not found")
    return serialize_video(db, video)
