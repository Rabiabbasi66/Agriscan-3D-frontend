// Login / register / logout controls for the JWT endpoints, through the shared
// api.js client. Rendered inside the Prediction History section.
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function AuthPanel() {
  const { user, isLoggedIn, isRestoring, login, register, logout } = useAuth();
  const [mode, setMode] = useState('login'); // login | register
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ email, password, fullName, phone });
        // After successful registration, log straight in.
        await login(email, password);
      }
    } catch (err) {
      setError(err && err.message ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (isRestoring) {
    return (
      <p className="meta-text mb-4" role="status">
        Restoring session…
      </p>
    );
  }

  if (isLoggedIn) {
    return (
      <div className="agri-card flex items-center justify-between flex-wrap gap-3 p-4 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--success)' }} />
          <span className="truncate" style={{ color: 'var(--foreground)', fontSize: '13px', fontWeight: 600 }}>
            {user && user.email ? user.email : 'SIGNED IN'}
          </span>
        </div>
        <button
          type="button"
          onClick={logout}
          className="btn btn-secondary"
          style={{ padding: '7px 13px', fontSize: '12px', letterSpacing: '0.04em' }}
        >
          LOGOUT
        </button>
      </div>
    );
  }

  const tabStyle = (active) => ({
    padding: '7px 14px',
    borderRadius: '8px',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.04em',
    border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
    color: active ? 'var(--primary-foreground)' : 'var(--foreground)',
    background: active ? 'var(--primary)' : 'transparent',
    cursor: 'pointer',
  });

  return (
    <form onSubmit={handleSubmit} className="agri-card p-5 mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={mode === 'login'}
            onClick={() => { setMode('login'); setError(''); }}
            style={tabStyle(mode === 'login')}
          >
            LOGIN
          </button>
          <button
            type="button"
            aria-pressed={mode === 'register'}
            onClick={() => { setMode('register'); setError(''); }}
            style={tabStyle(mode === 'register')}
          >
            REGISTER
          </button>
        </div>
        <p className="meta-text" style={{ fontSize: '12px' }}>
          Sign in so your scans are saved to your prediction history.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {mode === 'register' && (
          <>
            <input
              type="text"
              aria-label="Full name"
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              minLength={2}
              autoComplete="name"
              style={{ padding: '10px 12px', fontSize: '13px' }}
            />
            <input
              type="tel"
              aria-label="Phone number (optional)"
              placeholder="Phone (optional, e.g. +1234567890)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
              style={{ padding: '10px 12px', fontSize: '13px' }}
            />
          </>
        )}
        <input
          type="email"
          aria-label="Email address"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          style={{ padding: '10px 12px', fontSize: '13px' }}
        />
        <input
          type="password"
          aria-label={mode === 'register' ? 'New password' : 'Password'}
          placeholder={mode === 'register' ? 'Password (Aa1! — 8+ chars)' : 'Password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === 'register' ? 8 : undefined}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          style={{ padding: '10px 12px', fontSize: '13px' }}
        />
      </div>

      {error && (
        <p className="text-sm mt-3" role="alert" style={{ color: 'var(--danger)', fontWeight: 600 }}>{error}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary"
          style={{ padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', opacity: busy ? 0.6 : 1 }}
        >
          {busy ? 'PLEASE WAIT…' : mode === 'login' ? 'LOGIN' : 'CREATE ACCOUNT'}
        </button>
        {mode === 'login' && (
          <a
            href="/forgot-password"
            style={{ fontSize: '12px', color: 'var(--primary)', textDecoration: 'none' }}
          >
            Forgot password?
          </a>
        )}
      </div>
    </form>
  );
}
