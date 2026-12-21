import { useEffect, useRef, useState } from 'react';
import { ArrowDown, CalendarDays, LayoutGrid, Search, X } from 'lucide-react';
import { useResource } from './api';
import { categories, Empty, ErrorMessage, EventCard } from './ui';

export default function Discover({ revision }) {
  const explore = useRef(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('soonest');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 240);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ sort, q: query });
  if (category) params.set('category', category);
  const events = useResource(`/events?${params}`, revision);

  function clearFilters() {
    setSearch('');
    setQuery('');
    setCategory('');
    setSort('soonest');
  }

  return <>
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-content">
        <p className="hero-kicker"><CalendarDays size={15} /> COMSATS Islamabad</p>
        <h1 id="hero-heading">Make campus<br /> <em>your place.</em></h1>
        <p className="hero-description">Find workshops, performances, sports, and more. Make a plan and save your spot.</p>
        <button className="button accent" onClick={() => {
          explore.current.focus({ preventScroll: true });
          explore.current.scrollIntoView({ behavior: 'smooth' });
        }}>Explore events <ArrowDown size={17} /></button>
      </div>
    </section>

    <section className="discover" ref={explore} tabIndex={-1} aria-labelledby="explore-heading">
      <div className="section-heading">
        <div><h2 id="explore-heading">Explore events</h2><p>See what’s happening on campus.</p></div>
        <div className="search-field">
          <Search size={19} />
          <input aria-label="Search events" type="search" placeholder="Search events or venues" maxLength={100}
            value={search} onChange={event => setSearch(event.target.value)} />
          {search && <button className="icon-button" aria-label="Clear search" onClick={() => { setSearch(''); setQuery(''); }}><X size={17} /></button>}
        </div>
      </div>
      <div className="filter-row">
        <div className="categories" aria-label="Filter by event category">
          {[{ name: '', icon: LayoutGrid }, ...categories].map(({ name, icon: Icon }) =>
            <button key={name} type="button" className={`filter${category === name ? ' selected' : ''}`}
              aria-pressed={category === name} onClick={() => setCategory(name)}><Icon size={16} />{name || 'All events'}</button>
          )}
        </div>
        <select className="sort-select" aria-label="Sort events" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="soonest">Soonest first</option>
          <option value="latest">Latest first</option>
          <option value="seats">Most seats</option>
        </select>
      </div>
      <ErrorMessage>{events.error}</ErrorMessage>
      {events.data && <p className="result-count" aria-live="polite">{events.data.length} {events.data.length === 1 ? 'event' : 'events'}</p>}
      {events.pending && !events.data && <p className="loading" role="status">Loading events…</p>}
      {events.data?.length > 0 && <div className="event-grid">{events.data.map(event => <EventCard key={event.id} event={event} />)}</div>}
      {events.data?.length === 0 && <Empty icon={Search} title="No events found">
        {category || query ? <button className="button secondary" onClick={clearFilters}>Clear filters</button> : <p>Published events will appear here.</p>}
      </Empty>}
    </section>
  </>;
}
