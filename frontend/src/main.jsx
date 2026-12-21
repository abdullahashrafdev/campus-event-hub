import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, Compass, LayoutDashboard, LogOut, Ticket } from 'lucide-react';
import { api } from './api';
import Account from './account';
import { EventDetail, MyEvents } from './attendee';
import Discover from './discover';
import { Roster, Studio } from './organizer';
import { Brand, Empty, ErrorMessage, Toast } from './ui';
import './style.css';

function routeFromHash() {
  return window.location.hash.slice(1) || '/';
}

function App() {
  const [route, setRoute] = useState(routeFromHash);
  const [revision, setRevision] = useState(0);
  const [user, setUser] = useState(undefined);
  const [mode, setMode] = useState(null);
  const [message, setMessage] = useState('');
  const [accountError, setAccountError] = useState('');
  const checkingAccount = user === undefined;

  useEffect(() => {
    const controller = new AbortController();
    api('/auth/me', { signal: controller.signal }).then(setUser).catch(error => {
      if (controller.signal.aborted) return;
      setUser(null);
      setAccountError(error.message);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onRoute = () => {
      setRoute(routeFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onRoute);
    return () => window.removeEventListener('hashchange', onRoute);
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    const refreshOnFocus = () => setRevision(previous => previous + 1);
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, []);

  function refresh() {
    setRevision(previous => previous + 1);
  }

  async function signOut() {
    setAccountError('');
    try {
      await api('/auth/logout', { method: 'POST' });
      window.location.hash = '/';
      setUser(null);
      refresh();
      setMessage('Signed out.');
    } catch (error) {
      setAccountError(error.message);
    }
  }

  const eventMatch = route.match(/^\/event\/([1-9]\d{0,8})$/);
  const rosterMatch = route.match(/^\/roster\/([1-9]\d{0,8})$/);
  const requiredRole = route === '/my-events' ? 'attendee' :
    route === '/organizer' || rosterMatch ? 'organizer' : null;
  const pageProps = { revision, refresh, notify: setMessage };
  let page;

  if (requiredRole && checkingAccount) {
    page = <section className="inner-page"><p role="status">Loading your account…</p></section>;
  } else if (requiredRole && user?.role !== requiredRole) {
    page = <section className="inner-page"><Empty icon={CalendarDays} title={user ? 'This page is for ' + requiredRole + ' accounts' : 'Sign in to continue'}>
      {user ? <a href="#/" className="button secondary">Explore events</a> :
        <button className="button primary" onClick={() => setMode('login')}>Sign in</button>}
    </Empty></section>;
  } else if (route === '/') page = <Discover revision={revision} />;
  else if (route === '/my-events') page = <MyEvents revision={revision} />;
  else if (route === '/organizer') page = <Studio {...pageProps} />;
  else if (eventMatch) page = <EventDetail key={route} id={Number(eventMatch[1])} user={user} onSignIn={() => setMode('login')} {...pageProps} />;
  else if (rosterMatch) page = <Roster key={route} id={Number(rosterMatch[1])} {...pageProps} />;
  else page = <section className="inner-page"><Empty title="Page not found">
    <a className="button secondary" href="#/">Explore events</a>
  </Empty></section>;

  const discoverActive = route === '/' || Boolean(eventMatch);
  return <>
    <header className="site-header">
      <div className="site-header-inner">
        <Brand />
        <nav className="site-nav" aria-label="Main navigation">
          <a className={discoverActive ? 'active' : ''} aria-current={route === '/' ? 'page' : undefined} href="#/">
            <Compass size={17} /> <span>Discover</span>
          </a>
          {user?.role === 'attendee' && <a className={route === '/my-events' ? 'active' : ''}
            aria-current={route === '/my-events' ? 'page' : undefined} href="#/my-events"><Ticket size={17} /> <span>My events</span></a>}
          {user?.role === 'organizer' && <a className={requiredRole === 'organizer' ? 'active' : ''}
            aria-current={route === '/organizer' ? 'page' : undefined} href="#/organizer"><LayoutDashboard size={17} /> <span>Organizer studio</span></a>}
        </nav>
        <div className="account-actions">
          {user ? <>
            <span className="avatar" aria-hidden="true">{user.name.trim().slice(0, 1)}</span>
            <span className="user-name">{user.name}</span>
            <button className="icon-button" type="button" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={18} /></button>
          </> : !checkingAccount && <>
            <button className="button plain" onClick={() => setMode('login')}>Sign in</button>
            <button className="button primary" onClick={() => setMode('signup')}>Create account</button>
          </>}
        </div>
      </div>
    </header>
    <main className="container"><ErrorMessage>{accountError}</ErrorMessage>{page}</main>
    <footer className="site-footer"><div className="container footer-inner"><Brand /><span>CSC336 · Web Technologies</span></div></footer>
    <Toast message={message} close={() => setMessage('')} />
    {mode && <Account initialMode={mode} onClose={() => setMode(null)} onSignedIn={signedIn => {
      setMode(null);
      setAccountError('');
      setUser(signedIn);
      setMessage(`Signed in as ${signedIn.name}.`);
    }} />}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
