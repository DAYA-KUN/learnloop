from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.models.user import UserRole


class InstitutionOut(BaseModel):
    id: int
    name: str
    slug: str
    subscription_plan: str
    subscription_status: str
    is_active: bool

    model_config = {"from_attributes": True}


class LearningPolicy(BaseModel):
    """Admin-controlled quiz policy enforced by the browser extension."""

    interactive_enabled: bool = True
    quiz_interval_seconds: int = Field(default=300, ge=60, le=3600)
    retry_interval_seconds: int = Field(default=180, ge=30, le=1800)
    auto_pause: bool = True
    difficulty: str = "medium"
    allow_skip: bool = True


class ClassCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    description: str | None = None


class ClassOut(BaseModel):
    id: int
    class_code: str
    name: str
    description: str | None
    institution_id: int
    created_at: datetime
    student_count: int = 0

    model_config = {"from_attributes": True}


class InviteStudentRequest(BaseModel):
    email: EmailStr
    full_name: str
    class_id: int | None = None
    password: str | None = None


class CreateTeacherRequest(BaseModel):
    email: EmailStr
    full_name: str
    password: str = Field(min_length=8)


class StudentOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    student_code: str | None
    last_active_at: datetime | None
    is_active: bool
    class_names: list[str] = []
    total_learning_seconds: float = 0
    videos_completed: int = 0
    quiz_accuracy: float | None = None
    engagement_score: float = 0
    status: str = "Inactive"

    model_config = {"from_attributes": True}


class VideoProcessRequest(BaseModel):
    platform: str = "youtube"
    platform_video_id: str
    title: str
    channel: str | None = None
    url: str
    duration_seconds: int = 0
    thumbnail_url: str | None = None
    caption_segments: list[dict] | None = None
    force_reprocess: bool = False
    difficulty: str = "medium"
    # auto = keep video/caption language; en = English notes/summary/topics
    content_language: str = "auto"
    source_language: str | None = None
    description: str | None = None
    description_chapters: list[dict] | None = None


class TeacherQuestionCreate(BaseModel):
    """Schedule a teacher question for an existing video id OR by pasting a course/video URL."""

    video_id: int | None = None
    video_url: str | None = None
    video_title: str | None = None
    topic_id: int | None = None
    trigger_seconds: float
    prompt: str
    explanation: str | None = None
    question_type: str = "multiple_choice"
    difficulty: str = "medium"
    options: list[dict]


class TeacherQuestionBulkCreate(BaseModel):
    """Paste a video URL and upload a bank of 10–20 questions for shuffled student delivery."""

    video_id: int | None = None
    video_url: str | None = None
    video_title: str | None = None
    difficulty: str = "medium"
    questions: list[dict]


class LearningSettings(BaseModel):
    interactive_enabled: bool = True
    quiz_interval: str = "topic"  # 3m | 5m | 10m | topic | custom
    custom_interval_seconds: int | None = 300
    topic_based_quizzes: bool = True
    difficulty: str = "medium"
    language: str = "en"
    auto_pause: bool = True
    retry_interval_seconds: int = 180


class AnswerSubmit(BaseModel):
    question_id: int
    session_id: int | None = None
    selected_option_id: int | None = None
    free_text_answer: str | None = None
    was_skipped: bool = False


class SessionStart(BaseModel):
    video_id: int


class SessionUpdate(BaseModel):
    watch_seconds: float | None = None
    completed: bool | None = None
    event_type: str | None = None
    video_position: float | None = None


class AssignmentCreate(BaseModel):
    class_id: int
    video_id: int
    title: str
    instructions: str | None = None


class NoteUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    is_highlighted: bool | None = None


class BulkImportRequest(BaseModel):
    class_id: int
    rows: list[dict]


class DateRangeQuery(BaseModel):
    range: str = "7d"  # today | 7d | 30d | custom
    start: datetime | None = None
    end: datetime | None = None


class UserCreateAdmin(BaseModel):
    email: EmailStr
    full_name: str
    role: UserRole
    password: str = Field(min_length=8)
