import { useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Ticket, Users } from 'lucide-react';
import { api, useResource } from './api';
import { BackLink, Confirm, dateText, Empty, ErrorMessage, EventArt, Status, timeText } from './ui';

export function EventDetail({ id, user, revision, refresh, notify, onSignIn }) {
  const resource = useResource(`/events/${id}`, revision);
  const mine = useResource(user?.role === 'attendee' ? '/me/registrations' : null, revision);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const event = resource.data;
  const registration = mine.data?.find(entry => entry.event.id === id && entry.status !== 'canceled');
  if (!event) return <section className="inner-page">
    <BackLink /><ErrorMessage>{resource.error}</ErrorMessage>
    {resource.pending && <p className="loading" role="status">Loading event…</p>}
  </section>;

  const closed = event.status !== 'published' || Date.parse(event.starts_at) <= Date.now();
  const availability = event.seats_left ? `${event.seats_left} of ${event.capacity} seats left` : 'This event is full';

  async function reserve() {
    if (!user) { onSignIn(); return; }
    setPending(true);
    setError('');
    try {
      const entry = await api(`/events/${id}/registration`, { method: 'POST' });
      refresh();
      notify(entry.status === 'waitlisted' ? `You're on the waitlist at position ${entry.queue_position}.` : 'Your seat is reserved.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  return <section className="inner-page">
    <BackLink />
    <div className="detail-layout">
      <div className="detail-main">
        <EventArt event={event} />
        <div className="detail-copy">
          <span className="category-label">{event.category}</span>
          <h1>{event.title}</h1>
          <p className="muted">Hosted by {event.organizer_name}</p>
          <h2>About the event</h2>
          <p className="description">{event.description}</p>
        </div>
      </div>
      <aside className="reservation-panel">
        <h2>Event details</h2>
        <div className="detail-fact"><CalendarDays /><div><strong>{dateText(event.starts_at)}</strong><span>{timeText(event.starts_at)} to {timeText(event.ends_at)}{new Date(event.starts_at).toDateString() !== new Date(event.ends_at).toDateString() ? ` · ${dateText(event.ends_at)}` : ''}</span></div></div>
        <div className="detail-fact"><MapPin /><div><strong>Venue</strong><span>{event.venue}</span></div></div>
        <div className="detail-fact"><Users /><div><strong>Availability</strong><span>{event.status === 'canceled' ? 'Event canceled' : closed ? 'Registration closed' : availability}</span></div></div>
        <ErrorMessage>{error || mine.error || resource.error}</ErrorMessage>
        {registration ? <div className="reservation-state">
          <Status status={registration.status} />
          {registration.status === 'waitlisted' && <p>Waitlist position #{registration.queue_position}</p>}
          {!closed && registration.status !== 'checked_in' && <button className="text-button" onClick={() => setConfirm(true)}>Cancel registration</button>}
        </div> : user?.role !== 'organizer' && !closed && <button className="button primary full-width"
          disabled={user === undefined || pending || mine.pending} onClick={reserve}>
          <Ticket size={17} />{pending ? 'Working…' : event.seats_left ? 'Reserve a seat' : 'Join the waitlist'}
        </button>}
        {!registration && !closed && !event.seats_left && user?.role !== 'organizer' &&
          <p className="small-print">If a seat opens before the event, it goes to the first person on the waitlist.</p>}
      </aside>
    </div>
    {confirm && <Confirm title="Cancel your registration?" label="Cancel registration" onClose={() => setConfirm(false)}
      description="Your seat or waitlist position will be released."
      onConfirm={async () => {
        await api(`/events/${id}/registration`, { method: 'DELETE' });
        refresh();
        notify('Registration canceled.');
      }} />}
  </section>;
}

export function MyEvents({ revision }) {
  const resource = useResource('/me/registrations', revision);
  const [tab, setTab] = useState('upcoming');
  const isUpcoming = entry => entry.status !== 'canceled' && Date.parse(entry.event.ends_at) > Date.now();
  const items = resource.data?.filter(entry => isUpcoming(entry) === (tab === 'upcoming'));
  return <section className="inner-page">
    <BackLink />
    <div className="page-heading"><h1>My events</h1><p>See your reservations and waitlist positions.</p></div>
    <div className="tabs" aria-label="Filter registrations">
      <button className={tab === 'upcoming' ? 'active' : ''} aria-pressed={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Upcoming</button>
      <button className={tab === 'history' ? 'active' : ''} aria-pressed={tab === 'history'} onClick={() => setTab('history')}>History</button>
    </div>
    <ErrorMessage>{resource.error}</ErrorMessage>
    {resource.pending && !resource.data && <p className="loading" role="status">Loading registrations…</p>}
    {items?.length === 0 && <Empty icon={Ticket} title={tab === 'upcoming' ? 'No upcoming registrations' : 'No registration history'}>
      <a className="button secondary" href="#/">Explore events <ArrowRight size={16} /></a>
    </Empty>}
    {items?.length > 0 && <div className="registration-list">{items.map(({ event, id, status, queue_position }) =>
      <article className="registration-row" key={id}>
        <EventArt event={event} compact />
        <div className="registration-text">
          <h2><a href={`#/event/${event.id}`}>{event.title}</a></h2>
          <p className="event-meta"><CalendarDays size={15} />{dateText(event.starts_at)} · {timeText(event.starts_at)}</p>
          <p className="event-meta"><MapPin size={15} />{event.venue}</p>
        </div>
        <div className="registration-status"><Status status={status} />
          {status === 'waitlisted' && <small>Position #{queue_position}</small>}
        </div>
        <a className="card-link" aria-label={`View ${event.title}`} href={`#/event/${event.id}`}><ArrowRight size={18} /></a>
      </article>
    )}</div>}
  </section>;
}
