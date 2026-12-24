// Session layer over the FastAPI JWT endpoints (login/register/me/refresh).
// Access and refresh tokens live in sessionStorage via api.js; api.js renews
// an expired access token once and emits 'agriscan:session-expired' when the
// refresh token is rejected. A failed restore logs the session out.
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  setAuthTokens,
  clearAuthToken,
  logoutSession,
  fetchMe,
  getPredictions,
  hasAuthToken,
  loginUser as loginRequest,
  registerUser as registerRequest,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // status: restoring | loggedOut | loggedIn
  const [status, setStatus] = useState('restoring');
  const [user, setUser] = useState(null);

  // api.js clears both tokens and fires this event when the refresh token is
  // rejected, so the UI drops the session at once instead of waiting for the
  // next poll.
  useEffect(() => {
    const onExpired = () => {
      clearAuthToken();
      setUser(null);
      setStatus('loggedOut');
    };
    window.addEventListener('agriscan:session-expired', onExpired);
    return () => window.removeEventListener('agriscan:session-expired', onExpired);
  }, []);

  // Session restoration: validate any stored token before first paint settles.
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      // No stored token: skip the /auth/me round trip on anonymous page loads.
      if (!hasAuthToken()) {
        setStatus('loggedOut');
        return;
      }

      const me = await fetchMe();
      if (cancelled) return;
      if (me && me.data) {
        setUser(me.data);
        setStatus('loggedIn');
        return;
      }
      clearAuthToken();
      setStatus('loggedOut');
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email, password) => {
    const tokens = await loginRequest({ email, password });
    setAuthTokens({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    });

    const me = await fetchMe();
    if (!me || !me.data) {
      // Token issued but the profile call failed: keep the session with what
      // we know rather than bouncing the user back to the login form.
      setUser({ email });
      setStatus('loggedIn');
      return;
    }
    setUser(me.data);
    setStatus('loggedIn');
  };

  const register = async (payload) => {
    await registerRequest(payload);
  };

  const logout = () => {
    // Revoke the refresh-token chain on the server (best effort) after
    // clearing the local session.
    logoutSession();
    setUser(null);
    setStatus('loggedOut');
  };

  // Poll a cheap authenticated call; a null result plus a failed /auth/me
  // means the token is gone or expired, so drop the local session.
  useEffect(() => {
    if (status !== 'loggedIn') return undefined;

    let cancelled = false;
    const check = async () => {
      const result = await getPredictions({ page: 1, pageSize: 1 });
      if (!cancelled && result === null) {
        // Network/401 — confirm before logging out.
        const me = await fetchMe();
        if (!cancelled && !me) {
          clearAuthToken();
          setUser(null);
          setStatus('loggedOut');
        }
      }
    };

    const interval = setInterval(check, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [status]);

  const value = useMemo(() => ({
    status,
    user,
    isLoggedIn: status === 'loggedIn',
    isRestoring: status === 'restoring',
    login,
    register,
    logout,
  }), [status, user]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
