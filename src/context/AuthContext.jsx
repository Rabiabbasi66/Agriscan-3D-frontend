// Session layer over the FastAPI JWT endpoints (login/register/me/refresh).
// Access and refresh tokens live in sessionStorage via api.js; api.js renews
// an expired access token once and emits 'agriscan:session-expired' when the
// refresh token is rejected. Only a rejected session logs the user out — a
// temporary network or server failure keeps the stored session.
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  setAuthTokens,
  clearAuthToken,
  logoutSession,
  fetchMe,
  fetchSession,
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

      const result = await fetchSession();
      if (cancelled) return;
      if (result.status === 'ok' && result.user?.data) {
        setUser(result.user.data);
        setStatus('loggedIn');
        return;
      }
      if (result.status === 'transient') {
        // Offline or server error: keep the stored session so a later request
        // can recover it. The session-expired event still logs out if the
        // refresh token is rejected later.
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

  // Poll the session. Only an authenticated rejection drops the session; a
  // transient network or server failure keeps the user signed in.
  useEffect(() => {
    if (status !== 'loggedIn') return undefined;

    let cancelled = false;
    const check = async () => {
      const result = await fetchSession();
      if (!cancelled && result.status === 'unauthenticated') {
        clearAuthToken();
        setUser(null);
        setStatus('loggedOut');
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
