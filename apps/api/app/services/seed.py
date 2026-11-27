from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.analytics import LearningSession, StudentResponse
from app.models.class_models import Class, ClassMembership
from app.models.institution import Institution
from app.models.learning import Question, QuestionOption
from app.models.user import User, UserRole
from app.models.video import Assignment, Video
from app.services.video_pipeline import process_video_content


def slugify(name: str) -> str:
    return "".join(c.lower() if c.isalnum() else "-" for c in name).strip("-")[:80]


def seed_demo_data(db: Session) -> None:
    if db.query(Institution).filter(Institution.slug == "learnloop-academy").first():
        return

    inst = Institution(
        name="LearnLoop Academy",
        slug="learnloop-academy",
        domain="learnloop.edu",
        subscription_plan="pro",
        subscription_status="active",
        settings_json='{"learning_policy":{"interactive_enabled":true,"quiz_interval_seconds":300,"retry_interval_seconds":180,"auto_pause":true,"difficulty":"medium","allow_skip":true}}',
    )
    db.add(inst)
    db.flush()

    admin = User(
        institution_id=inst.id,
        email="admin@learnloop.edu",
        full_name="Aisha Rahman",
        hashed_password=hash_password("password123"),
        role=UserRole.admin,
        last_active_at=datetime.now(timezone.utc),
    )
    teacher = User(
        institution_id=inst.id,
        email="teacher@learnloop.edu",
        full_name="Daniel Park",
        hashed_password=hash_password("password123"),
        role=UserRole.teacher,
        last_active_at=datetime.now(timezone.utc),
    )
    student = User(
        institution_id=inst.id,
        email="student@learnloop.edu",
        full_name="Maya Chen",
        hashed_password=hash_password("password123"),
        role=UserRole.student,
        student_code="STU-1001",
        last_active_at=datetime.now(timezone.utc),
    )
    db.add_all([admin, teacher, student])
    db.flush()

    extra_students = []
    names = [
        ("Jordan Lee", "jordan.lee@learnloop.edu"),
        ("Priya Nair", "priya.nair@learnloop.edu"),
        ("Chris Alvarez", "chris.alvarez@learnloop.edu"),
        ("Sofia Rossi", "sofia.rossi@learnloop.edu"),
        ("Noah Kim", "noah.kim@learnloop.edu"),
        ("Amelia Brooks", "amelia.brooks@learnloop.edu"),
        ("Ethan Shah", "ethan.shah@learnloop.edu"),
        ("Lina Ortega", "lina.ortega@learnloop.edu"),
    ]
    for i, (name, email) in enumerate(names, start=2):
        u = User(
            institution_id=inst.id,
            email=email,
            full_name=name,
            hashed_password=hash_password("password123"),
            role=UserRole.student,
            student_code=f"STU-{1000 + i}",
            last_active_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 12)),
        )
        extra_students.append(u)
    db.add_all(extra_students)
    db.flush()

    class_a = Class(
        institution_id=inst.id,
        class_code="AI-101",
        name="Intro to AI",
        description="Foundations of artificial intelligence and machine learning.",
        created_by_id=teacher.id,
    )
    class_b = Class(
        institution_id=inst.id,
        class_code="DS-201",
        name="Data Science Lab",
        description="Applied analytics and model evaluation.",
        created_by_id=teacher.id,
    )
    db.add_all([class_a, class_b])
    db.flush()

    memberships = [
        ClassMembership(class_id=class_a.id, user_id=teacher.id, role_in_class="owner"),
        ClassMembership(class_id=class_b.id, user_id=teacher.id, role_in_class="owner"),
        ClassMembership(class_id=class_a.id, user_id=student.id, role_in_class="student"),
        ClassMembership(class_id=class_b.id, user_id=student.id, role_in_class="student"),
    ]
    for i, s in enumerate(extra_students):
        memberships.append(
            ClassMembership(
                class_id=class_a.id if i % 2 == 0 else class_b.id,
                user_id=s.id,
                role_in_class="student",
            )
        )
    db.add_all(memberships)

    video = Video(
        institution_id=inst.id,
        platform="youtube",
        platform_video_id="aircAruvnKk",
        title="But what is a Neural Network?",
        channel="3Blue1Brown",
        url="https://www.youtube.com/watch?v=aircAruvnKk",
        duration_seconds=1140,
        thumbnail_url="https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg",
        processing_status="pending",
    )
    db.add(video)
    db.flush()

    process_video_content(db, video, difficulty="medium")

    db.add(
        Assignment(
            institution_id=inst.id,
            class_id=class_a.id,
            video_id=video.id,
            title="Neural Networks Intro",
            instructions="Watch the video with LearnLoop quizzes enabled.",
            created_by_id=teacher.id,
        )
    )

    # Seed realistic responses / sessions for analytics
    questions = db.query(Question).join(Question.quiz).filter_by(video_id=video.id).all()
    all_students = [student] + extra_students
    now = datetime.now(timezone.utc)
    for s in all_students:
        for day_offset in range(random.randint(2, 6)):
            started = now - timedelta(days=day_offset, hours=random.randint(1, 8))
            watch = random.uniform(600, 1100)
            session = LearningSession(
                institution_id=inst.id,
                student_id=s.id,
                video_id=video.id,
                started_at=started,
                ended_at=started + timedelta(seconds=watch),
                watch_seconds=watch,
                completed=watch > 900,
            )
            db.add(session)
            db.flush()
            correct_count = 0
            skip_count = 0
            for q in questions:
                opts = db.query(QuestionOption).filter(QuestionOption.question_id == q.id).all()
                if not opts:
                    continue
                roll = random.random()
                if roll < 0.15:
                    skip_count += 1
                    db.add(
                        StudentResponse(
                            institution_id=inst.id,
                            student_id=s.id,
                            question_id=q.id,
                            session_id=session.id,
                            was_skipped=True,
                            answered_at=started + timedelta(minutes=5),
                        )
                    )
                else:
                    correct_opt = next((o for o in opts if o.is_correct), opts[0])
                    wrong_opts = [o for o in opts if not o.is_correct]
                    # Bias demo student toward better performance
                    success_p = 0.82 if s.email == "student@learnloop.edu" else random.uniform(0.45, 0.8)
                    chosen = correct_opt if random.random() < success_p else (wrong_opts[0] if wrong_opts else correct_opt)
                    is_correct = chosen.id == correct_opt.id
                    if is_correct:
                        correct_count += 1
                    db.add(
                        StudentResponse(
                            institution_id=inst.id,
                            student_id=s.id,
                            question_id=q.id,
                            session_id=session.id,
                            selected_option_id=chosen.id,
                            is_correct=is_correct,
                            was_skipped=False,
                            answered_at=started + timedelta(minutes=random.randint(3, 15)),
                        )
                    )
            session.questions_attempted = len(questions) - skip_count
            session.questions_correct = correct_count
            session.questions_skipped = skip_count
            db.add(session)

    db.commit()
