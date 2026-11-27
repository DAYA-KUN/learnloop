from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.models.institution import Institution
from app.models.user import User, UserRole
from app.schemas.auth import AuthResponse, LoginRequest, RegisterInstitutionRequest, UserOut
from app.services.seed import slugify

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register-institution", response_model=AuthResponse)
def register_institution(payload: RegisterInstitutionRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.admin_email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    base_slug = slugify(payload.institution_name) or "institution"
    slug = base_slug
    i = 1
    while db.query(Institution).filter(Institution.slug == slug).first():
        slug = f"{base_slug}-{i}"
        i += 1

    inst = Institution(name=payload.institution_name, slug=slug)
    db.add(inst)
    db.flush()

    user = User(
        institution_id=inst.id,
        email=payload.admin_email.lower(),
        full_name=payload.admin_full_name,
        hashed_password=hash_password(payload.password),
        role=UserRole.admin,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), {"role": user.role.value, "institution_id": user.institution_id})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account deactivated")
    token = create_access_token(str(user.id), {"role": user.role.value, "institution_id": user.institution_id})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)
