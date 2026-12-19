from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core.database import get_db
from ..core.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=254)
    workspace: str = Field(default="Acme Corporation", max_length=120)
    password: str = Field(..., min_length=4, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=4, max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
@router.post("/signup", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    existing = db.execute(text("SELECT id FROM users WHERE email = :email"), {"email": email}).fetchone()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    row = db.execute(
        text(
            """
            INSERT INTO users (name, email, workspace, password_hash)
            VALUES (:name, :email, :workspace, :password_hash)
            RETURNING id, name, email, workspace
            """
        ),
        {
            "name": payload.name.strip(),
            "email": email,
            "workspace": payload.workspace.strip() or "Acme Corporation",
            "password_hash": hash_password(payload.password),
        },
    ).fetchone()

    role_row = db.execute(text("SELECT id FROM roles WHERE name = 'Cloud Administrator'")).fetchone()
    if role_row:
        db.execute(
            text("INSERT INTO user_roles (user_id, role_id) VALUES (:uid, :rid) ON CONFLICT DO NOTHING"),
            {"uid": row.id, "rid": role_row.id},
        )
    db.commit()

    token = create_access_token(str(row.id), row.email, ["Cloud Administrator"])
    return {
        "token": token,
        "user": {
            "id": str(row.id),
            "name": row.name,
            "email": row.email,
            "workspace": row.workspace,
            "role": "Cloud Administrator",
        },
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    row = db.execute(
        text("SELECT id, name, email, workspace, password_hash FROM users WHERE email = :email"),
        {"email": email},
    ).fetchone()
    if not row or not verify_password(payload.password, row.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    role_rows = db.execute(
        text(
            """
            SELECT r.name FROM roles r
            JOIN user_roles ur ON ur.role_id = r.id
            WHERE ur.user_id = :uid
            """
        ),
        {"uid": row.id},
    ).fetchall()
    roles = [r.name for r in role_rows] or ["Cloud Administrator"]
    token = create_access_token(str(row.id), row.email, roles)

    return {
        "token": token,
        "user": {
            "id": str(row.id),
            "name": row.name,
            "email": row.email,
            "workspace": row.workspace,
            "role": roles[0],
            "roles": roles,
        },
    }


@router.post("/logout")
def logout():
    return {"status": "logged_out"}


@router.get("/me")
def me(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.execute(
        text("SELECT id, name, email, workspace FROM users WHERE id = CAST(:uid AS uuid)"),
        {"uid": current_user["sub"]},
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    return {
        "user": {
            "id": str(row.id),
            "name": row.name,
            "email": row.email,
            "workspace": row.workspace,
            "roles": current_user.get("roles", []),
        }
    }
