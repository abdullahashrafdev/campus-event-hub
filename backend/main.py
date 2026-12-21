from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from . import auth, events, registrations
from .database import Base, DB, ROOT, engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    yield
    engine.dispose()


app = FastAPI(title="Campus Event Hub", version="1.0.0", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(events.router)
app.include_router(registrations.router)


@app.get("/api/health", tags=["Health"])
def health(db: DB):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


dist = ROOT / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
