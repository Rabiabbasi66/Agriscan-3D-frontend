// Standalone /forgot-password page. Rendered by main.jsx when the path
// matches — the app has no router, so navigation is plain anchors.
import React, { useState } from 'react';
import { forgotPassword } from '../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await forgotPassword(email);
      // The backend response is intentionally generic — show it as-is so the
      // page never reveals whether the email is registered.
      setSent(true);
    } catch (err) {
      setError(err && err.message ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="agri-card" style={{ maxWidth: '440px', margin: '48px auto', padding: '32px 28px' }}>
      <p className="eyebrow" style={{ marginBottom: '8px' }}>AGRISCAN 3D</p>
      <h1 className="section-title" style={{ fontSize: '24px', marginBottom: '8px' }}>
        Reset your password
      </h1>
      <p className="meta-text" style={{ fontSize: '13px', marginBottom: '20px' }}>
        Enter your account email and we will send you a reset link.
      </p>

      {sent ? (
        <div role="status">
          <p style={{ color: 'var(--success)', fontWeight: 600, fontSize: '14px', marginBottom: '8px' }}>
            If this email is registered, a reset link has been sent.
          </p>
          <p className="meta-text" style={{ fontSize: '13px', marginBottom: '20px' }}>
            The link expires in 30 minutes. If you do not see it, check your spam folder.
          </p>
          <a href="/" className="btn btn-secondary" style={{ display: 'inline-block', padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', textDecoration: 'none' }}>
            BACK TO SIGN IN
          </a>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor="forgot-email" className="field-label" style={{ display: 'block', fontSize: '12px', marginBottom: '6px' }}>
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            style={{ width: '100%', padding: '10px 12px', fontSize: '13px', marginBottom: '16px' }}
          />

          {error && (
            <p className="text-sm" role="alert" style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '12px' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary"
            style={{ padding: '10px 18px', fontSize: '12px', letterSpacing: '0.06em', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? 'SENDING…' : 'SEND RESET LINK'}
          </button>

          <p className="meta-text" style={{ fontSize: '12px', marginTop: '16px' }}>
            Remembered it? <a href="/" style={{ color: 'var(--primary)' }}>Back to sign in</a>
          </p>
        </form>
      )}
    </div>
  );
}
