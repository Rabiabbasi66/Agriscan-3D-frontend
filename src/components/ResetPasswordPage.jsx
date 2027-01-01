// Standalone /reset-password?token=... page. The raw token is read once,
// stripped from the URL via history.replaceState, and only ever sent to the
// backend in the reset request body — it is never stored or logged.
import React, { useState } from 'react';
import { resetPassword, takeResetTokenFromUrl, validateNewPassword } from '../services/api';

// Pull the token out of the query string and immediately scrub it from the
// address bar so it does not linger in history, screenshots or referrers.
const readAndScrubToken = () => takeResetTokenFromUrl(window.location, window.history);

const PasswordInput = ({ id, label, value, onChange, autoComplete }) => {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="field-label" style={{ display: 'block', fontSize: '12px', marginBottom: '6px' }}>
        {label}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={8}
          maxLength={72}
          autoComplete={autoComplete}
          style={{ width: '100%', padding: '10px 84px 10px 12px', fontSize: '13px' }}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          style={{
            position: 'absolute',
            right: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            color: 'var(--primary)',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.05em',
            cursor: 'pointer',
            padding: '4px 6px',
          }}
        >
          {show ? 'HIDE' : 'SHOW'}
        </button>
      </div>
    </div>
  );
};

export default function ResetPasswordPage() {
  const [token] = useState(readAndScrubToken);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const ruleError = validateNewPassword(password);
    if (ruleError) {
      setError(ruleError);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err && err.message ? err.message : 'This reset link is invalid or has expired.');
    } finally {
      setBusy(false);
    }
  };

  const card = { maxWidth: '440px', margin: '48px auto', padding: '32px 28px' };

  if (done) {
    return (
      <div className="agri-card" style={card} role="status">
        <p className="eyebrow" style={{ marginBottom: '8px' }}>AGRISCAN 3D</p>
        <h1 className="section-title" style={{ fontSize: '24px', marginBottom: '8px' }}>
          Password updated
        </h1>
        <p className="meta-text" style={{ fontSize: '13px', marginBottom: '20px' }}>
          Your password has been reset and all previous sessions were signed out.
          You can now sign in with your new password.
        </p>
        <a href="/" className="btn btn-primary" style={{ display: 'inline-block', padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', textDecoration: 'none' }}>
          BACK TO SIGN IN
        </a>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="agri-card" style={card} role="alert">
        <p className="eyebrow" style={{ marginBottom: '8px' }}>AGRISCAN 3D</p>
        <h1 className="section-title" style={{ fontSize: '24px', marginBottom: '8px' }}>
          Invalid reset link
        </h1>
        <p className="meta-text" style={{ fontSize: '13px', marginBottom: '20px' }}>
          This reset link is invalid or has expired. Please request a new one.
        </p>
        <a href="/forgot-password" className="btn btn-primary" style={{ display: 'inline-block', padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', textDecoration: 'none', marginRight: '10px' }}>
          REQUEST NEW LINK
        </a>
        <a href="/" className="btn btn-secondary" style={{ display: 'inline-block', padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', textDecoration: 'none' }}>
          BACK TO SIGN IN
        </a>
      </div>
    );
  }

  return (
    <div className="agri-card" style={card}>
      <p className="eyebrow" style={{ marginBottom: '8px' }}>AGRISCAN 3D</p>
      <h1 className="section-title" style={{ fontSize: '24px', marginBottom: '8px' }}>
        Choose a new password
      </h1>
      <p className="meta-text" style={{ fontSize: '13px', marginBottom: '20px' }}>
        8+ characters with uppercase, lowercase, a digit and a special character.
      </p>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-3">
          <PasswordInput
            id="new-password"
            label="New password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
          <PasswordInput
            id="confirm-password"
            label="Confirm password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
          />
        </div>

        {error && (
          <p className="text-sm" role="alert" style={{ color: 'var(--danger)', fontWeight: 600, marginTop: '12px' }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary"
          style={{ marginTop: '16px', padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', opacity: busy ? 0.6 : 1 }}
        >
          {busy ? 'RESETTING…' : 'RESET PASSWORD'}
        </button>

        <p className="meta-text" style={{ fontSize: '12px', marginTop: '16px' }}>
          Link expired? <a href="/forgot-password" style={{ color: 'var(--primary)' }}>Request a new one</a>
        </p>
      </form>
    </div>
  );
}
