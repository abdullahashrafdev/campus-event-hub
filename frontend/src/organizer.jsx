import { useState } from 'react';
import { CalendarDays, CalendarPlus2, Check, ClipboardList, MapPin, Plus, Search, Users } from 'lucide-react';
import { api, useResource } from './api';
import { BackLink, categories, Confirm, dateText, Empty, ErrorMessage, EventArt, Modal, Status, timeText } from './ui';

const organizerPath = '/organizer/events';

function localInput(value) {
  if (!value) return '';
  const date = new Date(value);
  const localTime = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 16);
}

function Editor({ event, onClose, onSave }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function save(formEvent) {
    formEvent.preventDefault();
    const values = Object.fromEntries(new FormData(formEvent.currentTarget));
    const body = {
      ...values, capacity: Number(values.capacity),
      starts_at: new Date(values.starts_at).toISOString(), ends_at: new Date(values.ends_at).toISOString(),
    };
    setPending(true);
    setError('');
    try {
      await api(event ? `${organizerPath}/${event.id}` : organizerPath, { method: event ? 'PUT' : 'POST', body });
      onSave(event ? 'Event updated.' : 'Draft created.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  return <Modal title={event ? 'Edit event' : 'Create an event'} onClose={onClose}>
    <form className="form" onSubmit={save}>
      <label>Event title<input name="title" defaultValue={event?.title} minLength={4} maxLength={100} required /></label>
      <div className="form-columns">
        <label>Category<select name="category" defaultValue={event?.category || 'Workshops'}>
          {categories.map(category => <option key={category.name}>{category.name}</option>)}
        </select></label>
        <label>Capacity<input name="capacity" type="number" defaultValue={event?.capacity || 25} min={1} max={1000} required /></label>
      </div>
      <label>Venue<input name="venue" defaultValue={event?.venue} minLength={2} maxLength={120} required /></label>
      <div className="form-columns">
        <label>Starts at<input name="starts_at" type="datetime-local" defaultValue={localInput(event?.starts_at)} required /></label>
        <label>Ends at<input name="ends_at" type="datetime-local" defaultValue={localInput(event?.ends_at)} required /></label>
      </div>
      <label>Description<textarea name="description" defaultValue={event?.description} rows={4} minLength={12} maxLength={4000} required /></label>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="modal-actions">
        <button type="button" className="button secondary" onClick={onClose}>Close</button>
        <button className="button primary" disabled={pending}>{pending ? 'Saving…' : event ? 'Save changes' : 'Save draft'}</button>
      </div>
    </form>
  </Modal>;
}

export function Studio({ revision, refresh, notify }) {
  const resource = useResource(organizerPath, revision);
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const events = resource.data || [];

  async function publish(id) {
    setPending(id);
    setError('');
    try {
      await api(`${organizerPath}/${id}/publish`, { method: 'POST' });
      refresh();
      notify('Event published.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(null);
    }
  }

  return <section className="inner-page">
    <BackLink />
    <div className="page-heading split-heading">
      <div><h1>Organizer studio</h1><p>Publish events and manage attendance.</p></div>
      <button className="button primary" onClick={() => setEditor({})}><Plus size={18} /> Create event</button>
    </div>
    <ErrorMessage>{error || resource.error}</ErrorMessage>
    {resource.pending && !resource.data && <p className="loading" role="status">Loading your events…</p>}
    {resource.data?.length === 0 && <Empty icon={CalendarPlus2} title="Create your first event">
      <button className="button secondary" onClick={() => setEditor({})}>Create event</button>
    </Empty>}
    <div className="studio-grid">{events.map(event => {
      const upcoming = Date.parse(event.starts_at) > Date.now();
      const canEdit = event.status === 'draft' || (event.status === 'published' && upcoming);
      return <article className="studio-card" key={event.id}>
        <EventArt event={event} compact />
        <div className="studio-card-body">
          <div className="studio-title"><h2>{event.title}</h2><Status status={event.status} /></div>
          <p className="event-meta"><CalendarDays size={15} /> {dateText(event.starts_at)} · {timeText(event.starts_at)}</p>
          <p className="event-meta"><MapPin size={15} /> {event.venue}</p>
          <p className="event-meta"><Users size={15} /> {event.confirmed_count}/{event.capacity} booked · {event.waitlist_count} waitlisted</p>
          <div className="action-group studio-actions">
            {event.status !== 'draft' && <a className="button secondary small" href={`#/roster/${event.id}`}>View roster</a>}
            {canEdit && <button className="button secondary small" onClick={() => setEditor({ event })}>Edit</button>}
            {event.status === 'draft' && <>
              <button className="button primary small" disabled={!upcoming || pending !== null} onClick={() => publish(event.id)}>{pending === event.id ? 'Publishing…' : 'Publish'}</button>
              <button className="text-button danger-text" onClick={() => setConfirm({ event, deleteDraft: true })}>Delete draft</button>
            </>}
            {canEdit && event.status === 'published' &&
              <button className="text-button danger-text" onClick={() => setConfirm({ event, deleteDraft: false })}>Cancel event</button>}
          </div>
        </div>
      </article>;
    })}</div>
    {editor && <Editor event={editor.event} onClose={() => setEditor(null)} onSave={message => {
      setEditor(null); refresh(); notify(message);
    }} />}
    {confirm && <Confirm title={confirm.deleteDraft ? 'Delete this draft?' : 'Cancel this event?'}
      description={confirm.deleteDraft ? 'The draft will be permanently removed.' : 'The event will leave the catalog and its registrations will be canceled.'}
      label={confirm.deleteDraft ? 'Delete draft' : 'Cancel event'} onClose={() => setConfirm(null)}
      onConfirm={async () => {
        const path = `${organizerPath}/${confirm.event.id}`;
        await api(confirm.deleteDraft ? path : `${path}/cancel`, { method: confirm.deleteDraft ? 'DELETE' : 'POST' });
        refresh();
        notify(confirm.deleteDraft ? 'Draft deleted.' : 'Event canceled.');
      }} />}
  </section>;
}

export function Roster({ id, revision, refresh, notify }) {
  const event = useResource(`/events/${id}`, revision);
  const roster = useResource(`${organizerPath}/${id}/roster`, revision);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const now = Date.now();
  const eventData = event.data;
  const canCheckIn = eventData?.status === 'published' &&
    now >= Date.parse(eventData.starts_at) - 3600000 && now < Date.parse(eventData.ends_at);
  const entries = roster.data?.filter(entry =>
    (!filter || entry.status === filter) &&
    `${entry.attendee_name} ${entry.attendee_email}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  async function checkIn(registrationId) {
    setPending(registrationId);
    setError('');
    try {
      await api(`${organizerPath}/${id}/roster/${registrationId}/check-in`, { method: 'POST' });
      refresh();
      notify('Attendee checked in.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(null);
    }
  }

  return <section className="inner-page">
    <BackLink href="#/organizer">Organizer studio</BackLink>
    <div className="page-heading"><h1>{eventData?.title || 'Event roster'}</h1>
      <p>Attendee roster · Check-in opens one hour before the event.</p></div>
    <div className="roster-toolbar">
      <div className="search-field"><Search size={19} />
        <input type="search" aria-label="Search attendees" placeholder="Search names or emails" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <select className="sort-select" aria-label="Filter registrations by status" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All statuses</option><option value="confirmed">Confirmed</option>
        <option value="waitlisted">Waitlisted</option><option value="checked_in">Checked in</option><option value="canceled">Canceled</option>
      </select>
    </div>
    <ErrorMessage>{error || roster.error || event.error}</ErrorMessage>
    {roster.pending && !roster.data && <p className="loading" role="status">Loading attendee roster…</p>}
    {entries?.length === 0 && <Empty icon={ClipboardList} title={filter || search ? 'No matching registrations' : 'No registrations yet'} />}
    {entries?.length > 0 && <div className="table-wrap">
      <table><thead><tr><th>Attendee</th><th>Status</th><th>Check-in</th></tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.id}>
          <td><strong>{entry.attendee_name}</strong><span>{entry.attendee_email}</span></td>
          <td><Status status={entry.status} /> {entry.queue_position && <small>#{entry.queue_position}</small>}</td>
          <td>{entry.checked_in_at ? timeText(entry.checked_in_at) : entry.status === 'confirmed' && canCheckIn ?
            <button className="button secondary small" disabled={pending !== null} onClick={() => checkIn(entry.id)}>
              <Check size={16} />{pending === entry.id ? 'Working…' : 'Check in'}
            </button> : '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
