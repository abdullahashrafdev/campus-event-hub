from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from .auth import Organizer
from .database import DB
from .models import Event, Registration, User
from .schemas import Category, EventInput, EventView

router = APIRouter(prefix="/api", tags=["Events"])
SEAT_STATUSES = ("confirmed", "checked_in")


def counts_for(db: Session, event_ids: list[int]) -> dict:
    if not event_ids:
        return {}
    rows = db.execute(
        select(Registration.event_id, Registration.status, func.count())
        .where(Registration.event_id.in_(event_ids))
        .group_by(Registration.event_id, Registration.status)
    )
    return {(event_id, status): count for event_id, status, count in rows}


def event_view(event: Event, counts: dict) -> EventView:
    used = sum(counts.get((event.id, status), 0) for status in SEAT_STATUSES)
    return EventView(
        id=event.id,
        title=event.title,
        description=event.description,
        category=event.category,
        venue=event.venue,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        capacity=event.capacity,
        status=event.status,
        organizer_name=event.organizer.name,
        confirmed_count=used,
        seats_left=event.capacity - used,
        waitlist_count=counts.get((event.id, "waitlisted"), 0),
    )


def fetch_event(db: Session, event_id: int, *, lock: bool = False) -> Event:
    stmt = select(Event).where(Event.id == event_id)
    if lock:
        stmt = stmt.with_for_update()
    event = db.scalar(stmt)
    if event is None:
        raise HTTPException(404, "Event not found.")
    return event


def owned_event(db: Session, event_id: int, organizer: User, *, lock: bool = False) -> Event:
    event = fetch_event(db, event_id, lock=lock)
    if event.organizer_id != organizer.id:
        raise HTTPException(404, "Event not found.")
    return event


def occupied_seats(db: Session, event_id: int) -> int:
    return db.scalar(
        select(func.count()).select_from(Registration).where(
            Registration.event_id == event_id,
            Registration.status.in_(SEAT_STATUSES),
        )
    )


def fill_open_seats(db: Session, event: Event):
    # Every mutation of capacity or registration state holds the same event row lock.
    if event.status != "published" or event.starts_at <= datetime.now(UTC):
        return
    open_seats = event.capacity - occupied_seats(db, event.id)
    if open_seats <= 0:
        return
    queue = db.scalars(
        select(Registration)
        .where(Registration.event_id == event.id, Registration.status == "waitlisted")
        .order_by(Registration.joined_at, Registration.id)
        .limit(open_seats)
    )
    for entry in queue:
        entry.status = "confirmed"


def future_schedule(starts_at: datetime):
    if starts_at <= datetime.now(UTC):
        raise HTTPException(422, "Choose a start time in the future.")


@router.get("/events", response_model=list[EventView])
def events(
    db: DB,
    q: str = Query(default="", max_length=100),
    category: Category | None = None,
    sort: Literal["soonest", "latest", "seats"] = "soonest",
):
    stmt = (
        select(Event)
        .options(joinedload(Event.organizer))
        .where(Event.status == "published", Event.ends_at > datetime.now(UTC))
    )
    term = q.strip()
    if term:
        stmt = stmt.where(
            Event.title.icontains(term, autoescape=True)
            | Event.venue.icontains(term, autoescape=True)
            | Event.description.icontains(term, autoescape=True)
        )
    if category:
        stmt = stmt.where(Event.category == category)
    stmt = stmt.order_by(Event.starts_at.desc() if sort == "latest" else Event.starts_at, Event.id)
    results = db.scalars(stmt).all()
    counts = counts_for(db, [event.id for event in results])
    views = [event_view(event, counts) for event in results]
    return sorted(views, key=lambda event: -event.seats_left) if sort == "seats" else views


@router.get("/events/{event_id}", response_model=EventView)
def event_detail(event_id: int, db: DB):
    event = fetch_event(db, event_id)
    if event.status == "draft":
        raise HTTPException(404, "Event not found.")
    return event_view(event, counts_for(db, [event.id]))


@router.get("/organizer/events", response_model=list[EventView])
def organizer_events(db: DB, organizer: Organizer):
    results = db.scalars(
        select(Event).options(joinedload(Event.organizer))
        .where(Event.organizer_id == organizer.id).order_by(Event.starts_at.desc(), Event.id)
    ).all()
    counts = counts_for(db, [event.id for event in results])
    return [event_view(event, counts) for event in results]


@router.post("/organizer/events", response_model=EventView, status_code=201)
def create_event(data: EventInput, db: DB, organizer: Organizer):
    future_schedule(data.starts_at)
    event = Event(**data.model_dump(), organizer_id=organizer.id)
    db.add(event)
    db.commit()
    return event_view(event, {})


@router.put("/organizer/events/{event_id}", response_model=EventView)
def update_event(event_id: int, data: EventInput, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer, lock=True)
    if event.status == "canceled" or (event.status == "published" and event.starts_at <= datetime.now(UTC)):
        raise HTTPException(409, "Only upcoming, active events can be edited.")
    future_schedule(data.starts_at)
    if data.capacity < occupied_seats(db, event.id):
        raise HTTPException(409, "Capacity cannot be lower than the number of confirmed attendees.")
    for field, value in data.model_dump().items():
        setattr(event, field, value)
    fill_open_seats(db, event)
    db.commit()
    return event_view(event, counts_for(db, [event.id]))


@router.post("/organizer/events/{event_id}/publish", response_model=EventView)
def publish_event(event_id: int, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer, lock=True)
    if event.status != "draft":
        raise HTTPException(409, "Only draft events can be published.")
    future_schedule(event.starts_at)
    event.status = "published"
    db.commit()
    return event_view(event, {})


@router.delete("/organizer/events/{event_id}", status_code=204)
def delete_draft(event_id: int, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer, lock=True)
    if event.status != "draft":
        raise HTTPException(409, "Only draft events can be deleted.")
    db.delete(event)
    db.commit()


@router.post("/organizer/events/{event_id}/cancel", response_model=EventView)
def cancel_event(event_id: int, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer, lock=True)
    if event.status != "published" or event.starts_at <= datetime.now(UTC):
        raise HTTPException(409, "Only upcoming published events can be canceled.")
    if any(entry.status == "checked_in" for entry in event.registrations):
        raise HTTPException(409, "This event already has checked-in attendees.")
    event.status = "canceled"
    for entry in event.registrations:
        entry.status = "canceled"
    db.commit()
    return event_view(event, {})
