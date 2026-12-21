import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, CircleAlert, CircleCheck,
  CodeXml, MapPin, Mic2, Sprout, Trophy, Users, X,
} from 'lucide-react';

export const categories = [
  { name: 'Workshops', icon: CodeXml, key: 'workshops' },
  { name: 'Culture', icon: Mic2, key: 'culture' },
  { name: 'Sports', icon: Trophy, key: 'sports' },
  { name: 'Career', icon: BriefcaseBusiness, key: 'career' },
  { name: 'Community', icon: Sprout, key: 'community' },
];

export const dateText = value => new Date(value).toLocaleDateString(undefined, {
  weekday: 'short', month: 'short', day: 'numeric',
});
export const timeText = value => new Date(value).toLocaleTimeString(undefined, {
  hour: 'numeric', minute: '2-digit',
});

export function Brand() {
  return <a className="brand" href="#/" aria-label="Campus Event Hub home">
    <span className="brand-mark"><CalendarDays size={20} aria-hidden="true" /></span>
    <span>Campus<span className="brand-accent">Event</span> Hub</span>
  </a>;
}

export function ErrorMessage({ children }) {
  return children && <p className="error-message" role="alert"><CircleAlert size={18} />{children}</p>;
}

export function Empty({ icon: Icon = CalendarDays, title, children }) {
  return <div className="empty"><span className="empty-icon"><Icon size={24} /></span><h3>{title}</h3>{children}</div>;
}

export function BackLink({ href = '#/', children = 'Explore events' }) {
  return <a className="back-link" href={href}><ArrowLeft size={16} />{children}</a>;
}

export function Status({ status }) {
  const labels = {
    waitlisted: 'Waitlisted', confirmed: 'Confirmed', canceled: 'Canceled',
    checked_in: 'Checked in', draft: 'Draft', published: 'Published',
  };
  return <span className={`status status-${status}`}>{labels[status]}</span>;
}

export function EventArt({ event, compact = false }) {
  const category = categories.find(item => item.name === event.category);
  const Icon = category.icon;
  const start = new Date(event.starts_at);
  return <div className={`event-art art-${category.key}${compact ? ' art-compact' : ''}`}>
    <span className="event-art-icon" aria-hidden="true"><Icon size={30} strokeWidth={1.6} /></span>
    <time className="date-tile" dateTime={event.starts_at}>
      <span>{start.toLocaleDateString(undefined, { month: 'short' })}</span>
      <strong>{start.getDate()}</strong>
    </time>
  </div>;
}

export function EventCard({ event }) {
  const started = Date.parse(event.starts_at) <= Date.now();
  return <article className="event-card">
    <EventArt event={event} />
    <div className="event-card-content">
      <span className="category-label">{event.category}</span>
      <h3><a href={`#/event/${event.id}`}>{event.title}</a></h3>
      <p className="event-meta"><CalendarDays size={15} /> {dateText(event.starts_at)} · {timeText(event.starts_at)}</p>
      <p className="event-meta"><MapPin size={15} /> {event.venue}</p>
      <div className="event-card-footer">
        <span className={`availability${event.seats_left && !started ? ' available' : ''}`}>
          <Users size={15} />{started ? 'In progress' : event.seats_left ? `${event.seats_left} seats left` : 'Waitlist open'}
        </span>
        <a className="card-link" href={`#/event/${event.id}`} aria-label={`View ${event.title}`}><ArrowRight size={18} /></a>
      </div>
    </div>
  </article>;
}

export function Modal({ title, children, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className="modal" aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault();
    onClose();
  }}>
    <div className="modal-header"><h2 id="dialog-title">{title}</h2>
      <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}

export function Confirm({ title, description, label, onConfirm, onClose }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setPending(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }
  return <Modal title={title} onClose={() => { if (!pending) onClose(); }}>
    <p className="muted">{description}</p>
    <ErrorMessage>{error}</ErrorMessage>
    <div className="modal-actions">
      <button className="button secondary" disabled={pending} onClick={onClose}>Go back</button>
      <button className="button danger" disabled={pending} onClick={submit}>{pending ? 'Working…' : label}</button>
    </div>
  </Modal>;
}

export function Toast({ message, close }) {
  return message && <div className="toast" role="status">
    <CircleCheck size={20} /><span>{message}</span>
    <button className="icon-button" aria-label="Dismiss notification" onClick={close}><X size={16} /></button>
  </div>;
}
