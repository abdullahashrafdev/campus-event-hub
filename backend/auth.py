import hashlib
import hmac
import os
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .database import DB
from .models import LoginSession, User
from .schemas import Credentials, Signup, UserView

router = APIRouter(prefix="/api/auth", tags=["Account"])
COOKIE_NAME = "campus_session"
SESSION_AGE = timedelta(days=7)
CookieToken = Annotated[str | None, Cookie(alias=COOKIE_NAME)]


def password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt if salt is not None else secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=32768, r=8, p=3, maxmem=64 * 1024**2)
    return f"{salt.hex()}:{key.hex()}"


DUMMY_HASH = password_hash("invalid-password")


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(db: DB, token: CookieToken = None) -> User | None:
    if not token:
        return None
    session = db.get(LoginSession, token_hash(token))
    if session is None or session.expires_at <= datetime.now(UTC):
        return None
    return db.get(User, session.user_id)


CurrentUser = Annotated[User | None, Depends(current_user)]


def require_user(user: CurrentUser) -> User:
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


SignedIn = Annotated[User, Depends(require_user)]


def attendee_only(user: SignedIn) -> User:
    if user.role != "attendee":
        raise HTTPException(403, "An attendee account is required.")
    return user


def organizer_only(user: SignedIn) -> User:
    if user.role != "organizer":
        raise HTTPException(403, "An organizer account is required.")
    return user


Attendee = Annotated[User, Depends(attendee_only)]
Organizer = Annotated[User, Depends(organizer_only)]


def start_session(db: DB, user: User, response: Response, old_token: str | None):
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now))
    if old_token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(old_token)))
    db.add(LoginSession(token_hash=token_hash(token), user_id=user.id, expires_at=now + SESSION_AGE))
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=int(SESSION_AGE.total_seconds()),
        httponly=True,
        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
        samesite="strict",
    )


@router.post("/signup", response_model=UserView, status_code=201)
def signup(data: Signup, db: DB, response: Response, token: CookieToken = None):
    user = User(name=data.name, email=data.email, role=data.role, password_hash=password_hash(data.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "That email address already has an account.") from None
    start_session(db, user, response, token)
    return user


@router.post("/login", response_model=UserView)
def login(data: Credentials, db: DB, response: Response, token: CookieToken = None):
    user = db.scalar(select(User).where(User.email == data.email))
    stored = user.password_hash if user else DUMMY_HASH
    salt = bytes.fromhex(stored.split(":")[0])
    if not hmac.compare_digest(password_hash(data.password, salt), stored) or user is None:
        raise HTTPException(401, "Email or password is incorrect.")
    start_session(db, user, response, token)
    return user


@router.get("/me", response_model=UserView | None)
def me(user: CurrentUser):
    return user


@router.post("/logout", status_code=204)
def logout(db: DB, response: Response, token: CookieToken = None):
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE_NAME)
