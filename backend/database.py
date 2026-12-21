import os
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

engine = create_engine(
    os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://campus:campus@127.0.0.1:55432/campus_event_hub",
    ),
    pool_pre_ping=True,
)


class Base(DeclarativeBase):
    pass


def get_db():
    with Session(engine) as session:
        yield session


DB = Annotated[Session, Depends(get_db)]
