import { useState } from 'react';
import { api } from './api';
import { ErrorMessage, Modal } from './ui';

export default function Account({ initialMode, onClose, onSignedIn }) {
  const [mode, setMode] = useState(initialMode);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const signup = mode === 'signup';

  async function submit(body, action) {
    setPending(true);
    setError('');
    try {
      onSignedIn(await api(`/auth/${action}`, { method: 'POST', body }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function demo(account) {
    submit({ email: `${account}@campus.example`, password: 'CampusDemo2026!' }, 'login');
  }

  return <Modal title={signup ? 'Create your account' : 'Sign in'} onClose={onClose}>
    <form className="form" onSubmit={event => {
      event.preventDefault();
      submit(Object.fromEntries(new FormData(event.currentTarget)), mode);
    }}>
      {signup && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={80} required /></label>}
      <label>Email<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
      <label>Password<input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'}
        minLength={8} maxLength={128} required /></label>
      {signup && <label>Account type<select name="role" defaultValue="attendee">
        <option value="attendee">Attendee</option><option value="organizer">Organizer</option>
      </select></label>}
      <ErrorMessage>{error}</ErrorMessage>
      <button className="button primary form-submit" disabled={pending}>
        {pending ? 'Working…' : signup ? 'Create account' : 'Sign in'}
      </button>
    </form>
    <p className="account-switch">{signup ? 'Already have an account?' : 'New to Campus Event Hub?'}{' '}
      <button className="text-button" onClick={() => { setMode(signup ? 'login' : 'signup'); setError(''); }} disabled={pending}>
        {signup ? 'Sign in' : 'Create an account'}
      </button>
    </p>
    {!signup && <div className="demo-login">
      <p>Try a demo account</p>
      <div className="action-group">
        <button className="button secondary small" disabled={pending} onClick={() => demo('attendee')}>Attendee</button>
        <button className="button secondary small" disabled={pending} onClick={() => demo('organizer')}>Organizer</button>
      </div>
    </div>}
  </Modal>;
}
