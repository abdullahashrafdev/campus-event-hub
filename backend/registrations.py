from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select, tuple_
from sqlalchemy.orm import Session, joinedload

from .auth import Attendee, Organizer
from .database import DB
from .events import counts_for, event_view, fetch_event, fill_open_seats, occupied_seats, owned_event
from .models import Event, Registration
from .schemas import MyRegistration, RegistrationView, RosterEntry

router = APIRouter(prefix="/api", tags=["Registrations"])


def registration_view(db: Session, registration: Registration) -> RegistrationView:
    view = RegistrationView.model_validate(registration)
    if registration.status == "waitlisted":
        ahead = db.scalar(
            select(func.count()).select_from(Registration).where(
                Registration.event_id == registration.event_id,
                Registration.status == "waitlisted",
                tuple_(Registration.joined_at, Registration.id)
                < tuple_(registration.joined_at, registration.id),
            )
        )
        view.queue_position = ahead + 1
    return view


@router.post("/events/{event_id}/registration", response_model=RegistrationView)
def register(event_id: int, db: DB, attendee: Attendee):
    event = fetch_event(db, event_id, lock=True)
    if event.status != "published" or event.starts_at <= datetime.now(UTC):
        raise HTTPException(409, "Registration has closed for this event.")
    entry = db.scalar(select(Registration).filter_by(event_id=event.id, attendee_id=attendee.id))
    if entry is not None and entry.status != "canceled":
        return registration_view(db, entry)
    fill_open_seats(db, event)
    status = "confirmed" if occupied_seats(db, event.id) < event.capacity else "waitlisted"
    if entry is None:
        entry = Registration(event_id=event.id, attendee_id=attendee.id)
        db.add(entry)
    entry.status = status
    entry.joined_at = datetime.now(UTC)
    db.flush()
    result = registration_view(db, entry)
    db.commit()
    return result


@router.delete("/events/{event_id}/registration", status_code=204)
def cancel_registration(event_id: int, db: DB, attendee: Attendee):
    event = fetch_event(db, event_id, lock=True)
    entry = db.scalar(select(Registration).filter_by(event_id=event.id, attendee_id=attendee.id))
    if entry is None:
        raise HTTPException(404, "Registration not found.")
    if entry.status == "canceled":
        return
    if entry.status == "checked_in" or event.starts_at <= datetime.now(UTC):
        raise HTTPException(409, "This registration can no longer be canceled.")
    entry.status = "canceled"
    fill_open_seats(db, event)
    db.commit()


@router.get("/me/registrations", response_model=list[MyRegistration])
def my_registrations(db: DB, attendee: Attendee):
    results = db.scalars(
        select(Registration)
        .options(joinedload(Registration.event).joinedload(Event.organizer))
        .where(Registration.attendee_id == attendee.id)
    ).all()
    results.sort(key=lambda entry: (entry.event.starts_at, entry.id))
    counts = counts_for(db, [entry.event_id for entry in results])
    return [
        MyRegistration(**registration_view(db, entry).model_dump(), event=event_view(entry.event, counts))
        for entry in results
    ]


@router.get("/organizer/events/{event_id}/roster", response_model=list[RosterEntry])
def roster(event_id: int, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer)
    entries = db.scalars(
        select(Registration).options(joinedload(Registration.attendee))
        .where(Registration.event_id == event.id).order_by(Registration.joined_at, Registration.id)
    )
    position = 0
    result = []
    for entry in entries:
        view = RegistrationView.model_validate(entry)
        if entry.status == "waitlisted":
            position += 1
            view.queue_position = position
        result.append(RosterEntry(
            **view.model_dump(), attendee_name=entry.attendee.name, attendee_email=entry.attendee.email
        ))
    return result


@router.post("/organizer/events/{event_id}/roster/{registration_id}/check-in", response_model=RegistrationView)
def check_in(event_id: int, registration_id: int, db: DB, organizer: Organizer):
    event = owned_event(db, event_id, organizer, lock=True)
    entry = db.get(Registration, registration_id)
    if entry is None or entry.event_id != event.id:
        raise HTTPException(404, "Registration not found.")
    if entry.status == "checked_in":
        return entry
    now = datetime.now(UTC)
    if event.status != "published" or not event.starts_at - timedelta(hours=1) <= now < event.ends_at:
        raise HTTPException(409, "Check-in opens one hour before the event and closes when it ends.")
    if entry.status != "confirmed":
        raise HTTPException(409, "Only confirmed attendees can be checked in.")
    entry.status = "checked_in"
    entry.checked_in_at = now
    db.commit()
    return entry
