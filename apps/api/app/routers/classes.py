import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.class_models import Class, ClassMembership
from app.models.user import User, UserRole
from app.schemas.common import ClassCreate, ClassOut

router = APIRouter(prefix="/classes", tags=["classes"])


def _class_out(db: Session, klass: Class) -> ClassOut:
    count = (
        db.query(ClassMembership)
        .filter(ClassMembership.class_id == klass.id, ClassMembership.role_in_class == "student")
        .count()
    )
    return ClassOut(
        id=klass.id,
        class_code=klass.class_code,
        name=klass.name,
        description=klass.description,
        institution_id=klass.institution_id,
        created_at=klass.created_at,
        student_count=count,
    )


@router.get("", response_model=list[ClassOut])
def list_classes(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher, UserRole.student)),
):
    if user.role == UserRole.admin:
        classes = db.query(Class).filter(Class.institution_id == user.institution_id).all()
    else:
        class_ids = [
            m.class_id for m in db.query(ClassMembership).filter(ClassMembership.user_id == user.id).all()
        ]
        classes = db.query(Class).filter(Class.id.in_(class_ids or [-1])).all()
    return [_class_out(db, c) for c in classes]


@router.post("", response_model=ClassOut)
def create_class(
    payload: ClassCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher)),
):
    code = f"CLS-{secrets.token_hex(3).upper()}"
    while db.query(Class).filter(Class.class_code == code).first():
        code = f"CLS-{secrets.token_hex(3).upper()}"
    klass = Class(
        institution_id=user.institution_id,
        class_code=code,
        name=payload.name,
        description=payload.description,
        created_by_id=user.id,
    )
    db.add(klass)
    db.flush()
    db.add(ClassMembership(class_id=klass.id, user_id=user.id, role_in_class="owner"))
    db.commit()
    db.refresh(klass)
    return _class_out(db, klass)


@router.get("/{class_id}", response_model=ClassOut)
def get_class(
    class_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.admin, UserRole.teacher, UserRole.student)),
):
    klass = db.get(Class, class_id)
    if not klass or klass.institution_id != user.institution_id:
        raise HTTPException(status_code=404, detail="Class not found")
    return _class_out(db, klass)
