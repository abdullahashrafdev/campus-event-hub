# Campus Event Hub

Campus Event Hub is a campus events calendar and registration service for the CSC336 Web Technologies semester project. Students can discover campus events and reserve seats. Student societies and campus offices can publish events and manage attendance.

## Run locally on Windows

Start Docker Desktop, then run these commands in PowerShell from this folder. Python 3.11+, Node.js 20+, npm, and Docker Compose are required.

```powershell
powershell -ExecutionPolicy Bypass -File .\Start-Campus.ps1
```

Open [Campus Event Hub](http://127.0.0.1:8000). The script starts a PostgreSQL 16 container, installs the dependencies, builds the React SPA, seeds the demo data, and starts FastAPI. The [OpenAPI explorer](http://127.0.0.1:8000/docs) shows schemas and lets you call endpoints. Press Ctrl+C to stop the web server. Run `docker compose --project-name campus-event-hub stop` to stop PostgreSQL and retain its data.

Use `-Port 8010` to select another port or `-SkipDemo` to skip seeding an empty database. The script reuses installed npm packages unless the lockfile has changed. To connect to an existing PostgreSQL instance, set `DATABASE_URL` in `.env` using `.env.example` as a reference, then start FastAPI manually.

### Development mode

With PostgreSQL and the Python environment ready, run:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Vite forwards `/api` requests to FastAPI so the browser can use the same session cookie. Set `CAMPUS_API_URL` before starting Vite if FastAPI uses a different address.

### Demo accounts

All accounts below use the local demo password `CampusDemo2026!`. The sign-in dialog also offers one-click access to the first attendee and organizer accounts.

| Email | Role |
| --- | --- |
| `attendee@campus.example` | Attendee with a confirmed place at the career event |
| `friend@campus.example` | Attendee at position 1 on the career event waitlist |
| `organizer@campus.example` | Campus Activities Society organizer |
| `careers@campus.example` | Campus Careers Office organizer |

For a waitlist demo, sign in as the first attendee and cancel the registration for **From Campus to Career**. Sign in as the second attendee and open **My events**. The registration changes to **Confirmed**. To demonstrate check-in later, create an event that starts in the next hour, reserve a seat as an attendee, then open the roster as the organizer.

### Viva walkthrough

Follow one request from the screen to the database. Open an event and click **Reserve a seat**, then show how these files handle it.

1. `frontend/src/attendee.jsx` sends `POST /api/events/{id}/registration` through the Fetch helper in `frontend/src/api.js`. React reloads the event and registration state when the request succeeds.
2. `backend/auth.py` uses the session cookie to identify the user and checks that the user is an attendee.
3. `backend/registrations.py` locks the event row, checks if registration is still open, and saves the attendee as confirmed or waitlisted. `backend/models.py` defines the unique event-attendee pair in PostgreSQL.
4. The cancellation endpoint updates the registration and calls `fill_open_seats` in `backend/events.py`. The first waitlisted attendee gets the seat in the same database transaction.

For organizer CRUD, follow `frontend/src/organizer.jsx` to `backend/events.py`. `backend/schemas.py` validates required fields, dates and capacity before the handler saves the event.

## Application scope

| Actor | Supported workflows |
| --- | --- |
| Visitor | Browse published events, search by title, description, or venue, filter by category, sort results, view event details, and create an account. |
| Attendee | Reserve a seat, join an event's waitlist when full, cancel before the start, and view upcoming reservations and registration history. |
| Organizer | Create, edit, delete, and publish drafts. Edit or cancel upcoming events, review roster counts, search the roster, and check in confirmed attendees. |

React uses separate components for discovery, event details, attendee history, and organizer tools. Components accept props for shared data and actions. `useState` controls forms and filters, `useEffect` synchronizes navigation and fetches, and `useResource` handles asynchronous REST state via `fetch`.

## REST API

All routes are under `/api`. Authentication sets an HTTP-only session cookie. FastAPI enforces role and ownership checks. Pydantic validates email, password length, category, text lengths, timezone-aware dates, date order, and capacity.

| Method | Resource | Role and behavior |
| --- | --- | --- |
| POST | `/auth/signup`, `/auth/login` | Create or authenticate a user and start a session. |
| GET | `/auth/me` | Return the current account or null. |
| POST | `/auth/logout` | Revoke the session and clear the cookie. |
| GET | `/events`, `/events/{id}` | Public catalog and event details. Catalog accepts `q`, `category`, and `sort`. |
| GET | `/me/registrations` | Attendee reservations, history, and waitlist positions. |
| POST, DELETE | `/events/{id}/registration` | Attendee joins or cancels a registration. |
| GET, POST | `/organizer/events` | Organizer lists owned events or creates a draft. |
| PUT, DELETE | `/organizer/events/{id}` | Organizer updates an owned event or deletes a draft. |
| POST | `/organizer/events/{id}/publish` | Publish an owned draft. |
| POST | `/organizer/events/{id}/cancel` | Cancel an owned upcoming event and its registrations, provided check-in has not started for any attendee. |
| GET | `/organizer/events/{id}/roster` | Organizer retrieves an owned event's roster. |
| POST | `/organizer/events/{id}/roster/{registration_id}/check-in` | Check in a confirmed attendee from one hour before the start until the event ends. |

## PostgreSQL data design

| Table | Relationships and constraints |
| --- | --- |
| `users` | Primary key `id`, unique `email`, attendee or organizer role, password hash. |
| `login_sessions` | Token hash primary key, foreign key to `users.id`, expiration time. |
| `events` | Primary key `id`, organizer foreign key to `users.id`, category and venue, start/end timestamps, capacity of 1–1,000, draft/published/canceled state. |
| `registrations` | Primary key `id`, foreign keys to `events.id` and `users.id`, unique event-attendee pair, joined time, status, and optional check-in time. |

SQLAlchemy handles ORM persistence. Each event has one organizer and any number of registrations. A user can register for multiple events. PostgreSQL locks the event row when its capacity or registration state changes. A cancellation or capacity increase fills newly available seats in order of join time and registration ID. A checked-in attendee continues to occupy a seat.
