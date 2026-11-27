from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.models.analytics import StudentResponse
from app.models.learning import (
    Note,
    Question,
    QuestionOption,
    Quiz,
    Summary,
    Topic,
    Transcript,
    TranscriptSegment,
)
from app.models.video import Video
from app.services.ai import get_ai_provider


def process_video_content(
    db: Session,
    video: Video,
    caption_segments: list[dict] | None = None,
    difficulty: str = "medium",
    content_language: str = "auto",
    source_language: str | None = None,
    description_chapters: list[dict] | None = None,
) -> Video:
    ai = get_ai_provider()
    video.processing_status = "processing"
    db.add(video)
    db.flush()

    using_live_captions = bool(caption_segments)
    if using_live_captions:
        segments = caption_segments or []
        transcript_source = "captions"
    else:
        # No hardcoded lecture script — only a minimal placeholder so pipeline can run.
        # Real notes/quizzes quality requires live captions from the video page.
        duration_guess = float(video.duration_seconds or 600)
        segments = [
            {
                "start_seconds": 0,
                "end_seconds": duration_guess,
                "text": (
                    f"Video title: {video.title}. "
                    "No captions were available on this page. "
                    "Enable subtitles/captions on YouTube/Udemy/Coursera for full AI notes and quizzes."
                ),
            }
        ]
        transcript_source = "no_captions"

    duration = float(video.duration_seconds or segments[-1]["end_seconds"])

    # Clear prior AI-derived content with explicit SQL deletes.
    # ORM cascade was causing HTTP 500:
    # - student_responses.question_id is NOT NULL
    # - deleting Topic tried to null FKs on already-deleted Question instances
    ai_quiz_ids = [
        q.id
        for q in db.query(Quiz).filter(Quiz.video_id == video.id).all()
        if (getattr(q, "source", None) or "ai") != "teacher"
    ]
    ai_question_ids = [
        qid
        for (qid,) in db.query(Question.id).filter(Question.quiz_id.in_(ai_quiz_ids)).all()
    ] if ai_quiz_ids else []

    if ai_question_ids:
        db.query(StudentResponse).filter(StudentResponse.question_id.in_(ai_question_ids)).delete(
            synchronize_session=False
        )
        db.query(QuestionOption).filter(QuestionOption.question_id.in_(ai_question_ids)).delete(
            synchronize_session=False
        )
        db.query(Question).filter(Question.id.in_(ai_question_ids)).delete(synchronize_session=False)
    if ai_quiz_ids:
        db.query(Quiz).filter(Quiz.id.in_(ai_quiz_ids)).delete(synchronize_session=False)

    # Keep teacher quizzes; detach them from topics we are about to rebuild
    db.query(Quiz).filter(Quiz.video_id == video.id, Quiz.source == "teacher").update(
        {Quiz.topic_id: None}, synchronize_session=False
    )
    teacher_quiz_ids = [
        qid
        for (qid,) in db.query(Quiz.id)
        .filter(Quiz.video_id == video.id, Quiz.source == "teacher")
        .all()
    ]
    if teacher_quiz_ids:
        db.query(Question).filter(Question.quiz_id.in_(teacher_quiz_ids)).update(
            {Question.topic_id: None}, synchronize_session=False
        )

    db.query(Note).filter(Note.video_id == video.id, Note.is_ai_generated.is_(True)).delete(
        synchronize_session=False
    )
    db.query(Summary).filter(Summary.video_id == video.id).delete(synchronize_session=False)

    transcript_ids = [
        tid for (tid,) in db.query(Transcript.id).filter(Transcript.video_id == video.id).all()
    ]
    if transcript_ids:
        db.query(TranscriptSegment).filter(
            TranscriptSegment.transcript_id.in_(transcript_ids)
        ).delete(synchronize_session=False)
        db.query(Transcript).filter(Transcript.id.in_(transcript_ids)).delete(
            synchronize_session=False
        )

    topic_ids = [tid for (tid,) in db.query(Topic.id).filter(Topic.video_id == video.id).all()]
    if topic_ids:
        db.query(Note).filter(Note.topic_id.in_(topic_ids)).update(
            {Note.topic_id: None}, synchronize_session=False
        )
        db.query(Question).filter(Question.topic_id.in_(topic_ids)).update(
            {Question.topic_id: None}, synchronize_session=False
        )
        db.query(Topic).filter(Topic.id.in_(topic_ids)).delete(synchronize_session=False)

    db.expire_all()
    db.flush()

    topics_data = ai.segment_topics(
        video.title,
        segments,
        duration,
        description_chapters=description_chapters,
    )
    topic_objs: list[Topic] = []
    for t in topics_data:
        topic = Topic(
            video_id=video.id,
            title=t["title"],
            summary=t.get("summary"),
            start_seconds=t["start_seconds"],
            end_seconds=t["end_seconds"],
            order_index=t.get("order_index", 0),
        )
        db.add(topic)
        topic_objs.append(topic)
    db.flush()

    lang = (source_language or "und").split("-")[0]
    # content_language=en means captions were already translated client-side (tlang=en)
    if content_language and content_language != "auto":
        lang = content_language.split("-")[0]

    transcript = Transcript(
        video_id=video.id,
        language=lang or "und",
        source=transcript_source,
        status="ready",
    )
    db.add(transcript)
    db.flush()

    for seg in segments:
        topic_id = None
        mid = (float(seg["start_seconds"]) + float(seg["end_seconds"])) / 2
        for topic in topic_objs:
            if topic.start_seconds <= mid <= topic.end_seconds:
                topic_id = topic.id
                break
        db.add(
            TranscriptSegment(
                transcript_id=transcript.id,
                start_seconds=float(seg["start_seconds"]),
                end_seconds=float(seg["end_seconds"]),
                text=seg["text"],
                topic_id=topic_id,
            )
        )

    summary_data = ai.generate_summary(video.title, topics_data, segments)
    db.add(
        Summary(
            video_id=video.id,
            overview=summary_data["overview"],
            key_takeaways_json=json.dumps(summary_data.get("key_takeaways", [])),
            concepts_json=json.dumps(summary_data.get("concepts", [])),
            conclusions_json=json.dumps(summary_data.get("conclusions", [])),
            topic_summaries_json=json.dumps(summary_data.get("topic_summaries", [])),
        )
    )

    for note in ai.generate_notes(video.title, topics_data):
        topic_id = next((t.id for t in topic_objs if t.title == note.get("topic_title")), None)
        db.add(
            Note(
                video_id=video.id,
                topic_id=topic_id,
                title=note["title"],
                content=note["content"],
                is_ai_generated=True,
            )
        )

    topic_by_title = {t.title: t for t in topic_objs}
    for quiz_data in ai.generate_quizzes(video.title, topics_data, difficulty=difficulty):
        topic = topic_by_title.get(quiz_data.get("topic_title"))
        quiz = Quiz(
            video_id=video.id,
            title=quiz_data["title"],
            trigger_seconds=float(quiz_data["trigger_seconds"]),
            topic_id=topic.id if topic else None,
            source="ai",
        )
        db.add(quiz)
        db.flush()
        for qi, q in enumerate(quiz_data.get("questions", [])):
            question = Question(
                quiz_id=quiz.id,
                topic_id=topic.id if topic else None,
                question_type=q.get("question_type", "multiple_choice"),
                prompt=q["prompt"],
                explanation=q.get("explanation"),
                difficulty=q.get("difficulty", difficulty),
                order_index=qi,
            )
            db.add(question)
            db.flush()
            for opt in q.get("options", []):
                db.add(
                    QuestionOption(
                        question_id=question.id,
                        label=opt["label"],
                        text=opt["text"],
                        is_correct=bool(opt.get("is_correct")),
                    )
                )

    video.processing_status = "ready"
    db.add(video)
    db.commit()
    db.refresh(video)
    return video
