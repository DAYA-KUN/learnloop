import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import hash_password
from app.models.class_models import Class
from app.models.institution import Institution
from app.models.user import User, UserRole
from app.models.video import Video
from app.schemas.common import CreateTeacherRequest, InstitutionOut, LearningPolicy, UserCreateAdmin
from app.services.analytics import teacher_overview

router = APIRouter(prefix="/admin", tags=["admin"])

DEFAULT_POLICY = LearningPolicy().model_dump()


def _read_policy(inst: Institution) -> dict:
    try:
        raw = json.loads(inst.settings_json or "{}")
    except json.JSONDecodeError:
        raw = {}
    policy = {**DEFAULT_POLICY, **(raw.get("learning_policy") or {})}
    return policy


@router.get("/institution", response_model=InstitutionOut)
def get_institution(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    inst = db.get(Institution, user.institution_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found")
    return InstitutionOut.model_validate(inst)


@router.get("/overview")
def admin_overview(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    inst = db.get(Institution, user.institution_id)
    teachers = (
        db.query(User)
        .filter(User.institution_id == user.institution_id, User.role == UserRole.teacher)
        .count()
    )
    students = (
        db.query(User)
        .filter(User.institution_id == user.institution_id, User.role == UserRole.student)
        .count()
    )
    classes = db.query(Class).filter(Class.institution_id == user.institution_id).count()
    videos = db.query(Video).filter(Video.institution_id == user.institution_id).count()
    overview = teacher_overview(db, user.institution_id, user, range_key="30d")
    return {
        "institution": InstitutionOut.model_validate(inst) if inst else None,
        "counts": {
            "teachers": teachers,
            "students": students,
            "classes": classes,
            "videos": videos,
        },
        "usage": overview["totals"],
        "insights": overview["insights"],
    }


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    users = (
        db.query(User)
        .filter(User.institution_id == user.institution_id)
        .order_by(User.role, User.full_name)
        .all()
    )
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.value,
            "is_active": u.is_active,
            "student_code": u.student_code,
            "last_active_at": u.last_active_at,
        }
        for u in users
    ]


@router.post("/teachers")
def create_teacher(
    payload: CreateTeacherRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already exists")
    teacher = User(
        institution_id=user.institution_id,
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=UserRole.teacher,
    )
    db.add(teacher)
    db.commit()
    db.refresh(teacher)
    return {"id": teacher.id, "email": teacher.email, "full_name": teacher.full_name}


@router.post("/users")
def create_user(
    payload: UserCreateAdmin,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already exists")
    new_user = User(
        institution_id=user.institution_id,
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {"id": new_user.id, "email": new_user.email, "role": new_user.role.value}


@router.patch("/users/{user_id}/activation")
def set_activation(
    user_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    target = db.get(User, user_id)
    if not target or target.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == user.id and not is_active:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")
    target.is_active = is_active
    db.add(target)
    db.commit()
    return {"ok": True, "is_active": target.is_active}


@router.patch("/subscription")
def update_subscription(
    plan: str,
    status: str = "active",
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin)),
):
    inst = db.get(Institution, user.institution_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found")
    inst.subscription_plan = plan
    inst.subscription_status = status
    db.add(inst)
    db.commit()
    return InstitutionOut.model_validate(inst)


@router.get("/learning-policy")
def get_learning_policy(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Any authenticated institution member can read the admin quiz timer policy."""
    inst = db.get(Institution, user.institution_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found")
    return _read_policy(inst)


@router.put("/learning-policy")
def update_learning_policy(
    payload: LearningPolicy,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    inst = db.get(Institution, user.institution_id)
    if not inst:
        raise HTTPException(status_code=404, detail="Institution not found")
    try:
        raw = json.loads(inst.settings_json or "{}")
    except json.JSONDecodeError:
        raw = {}
    raw["learning_policy"] = payload.model_dump()
    inst.settings_json = json.dumps(raw)
    db.add(inst)
    db.commit()
    return payload
