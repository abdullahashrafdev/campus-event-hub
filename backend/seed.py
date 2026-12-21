"""Load a repeatable set of local demo accounts and events."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import password_hash
from .database import Base, engine
from .models import Event, Registration, User

PASSWORD = "CampusDemo2026!"


def main():
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        demo_email = "organizer@campus.example"
        if db.scalar(select(User).where(User.email == demo_email)):
            print("Campus Event Hub demo data is already loaded.")
            return
        club = User(name="Campus Activities Society", email=demo_email, role="organizer")
        host = User(name="Campus Careers Office", email="careers@campus.example", role="organizer")
        attendee = User(name="Ayesha Khan", email="attendee@campus.example", role="attendee")
        friend = User(name="Bilal Ahmed", email="friend@campus.example", role="attendee")
        for user in (club, host, attendee, friend):
            user.password_hash = password_hash(PASSWORD)
            db.add(user)
        db.flush()
        now = datetime.now(UTC).replace(second=0, microsecond=0)
        today = now.replace(hour=12, minute=0)
        items = [
            (club, "Build Your First Web App", "Workshops", "Innovation Lab · Room 204", today + timedelta(days=1), 24,
             "Build a small web application with a partner at this hands-on session from the Computing Society. Bring your laptop and charger. Beginners are welcome and starter files will be provided."),
            (club, "Open Mic Under the Lights", "Culture", "Central Courtyard", today + timedelta(days=2, hours=2), 60,
             "Settle in for an evening of acoustic sets, spoken word, and stories from fellow students. Doors open 30 minutes early. Sign up at the venue if you would like to perform."),
            (host, "From Campus to Career", "Career", "Seminar Hall · Block B", today + timedelta(days=3, hours=-3), 1,
             "Meet alumni and get candid feedback on the first draft of your CV. Bring a printed résumé or a digital copy. The first person on the waitlist will receive any seat that becomes available."),
            (club, "Friday Futsal Social", "Sports", "University Sports Complex", today + timedelta(days=4, hours=1), 30,
             "Drop in for short futsal matches and meet players from across campus. We will organize teams on arrival. Bring water and shoes suitable for an indoor court."),
            (club, "Campus Garden Workday", "Community", "Botanical Garden Gate", today + timedelta(days=5, hours=-4), 20,
             "Help plant seasonal seedlings and prepare the garden for the next semester. Tools and gloves are provided. Meet at the main garden gate."),
            (club, "Coffee and Club Meet-Up", "Community", "Students’ Commons", now + timedelta(minutes=40), 16,
             "Meet the people behind campus societies over coffee. Ask about upcoming events, find a club to join, or bring an idea for a new student activity."),
        ]
        events = []
        for organizer, title, category, venue, starts_at, capacity, description in items:
            event = Event(
                organizer_id=organizer.id, title=title, category=category, venue=venue,
                starts_at=starts_at, ends_at=starts_at + timedelta(hours=2), capacity=capacity,
                description=description, status="published",
            )
            db.add(event)
            events.append(event)
        db.flush()
        for event, user, status in (
            (events[2], attendee, "confirmed"),
            (events[2], friend, "waitlisted"),
            (events[5], attendee, "confirmed"),
        ):
            db.add(Registration(event_id=event.id, attendee_id=user.id, status=status))
        db.commit()
    print("Demo accounts and six campus events are ready.")


if __name__ == "__main__":
    main()
