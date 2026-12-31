// Statistics computed only from real data: the signed-in user's persisted
// predictions (GET /api/v1/predictions) plus this session's scans. Anonymous
// visitors see session-only figures; history requires sign-in.
import React, { useEffect, useMemo, useState } from 'react';
import { getPredictions } from '../services/api';
import { useAuth } from '../context/AuthContext';
import SectionHeader from './SectionHeader';

const PAGE_SIZE = 20; // matches the history API default bounds

function StatCard({ label, value, tone = 'var(--foreground)' }) {
  return (
    <div className="agri-card p-4">
      <div
        style={{
          fontFamily: "'DM Sans', sans-serif", fontSize: '10px', fontWeight: 700,
          color: 'var(--muted-foreground)', letterSpacing: '0.1em', textTransform: 'uppercase',
        }}
      >
        {label}
      </div>
      <div className="font-display font-700 text-base mt-0.5" style={{ color: tone }}>{value}</div>
    </div>
  );
}

function formatWhen(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function FieldAnalytics({ onDetectionSelect = null }) {
  const { isLoggedIn, isRestoring } = useAuth();
  const [status, setStatus] = useState('idle'); // idle | loading | ready | error
  const [history, setHistory] = useState(null); // first pages of persisted docs
  const [sessionScans, setSessionScans] = useState(0);
  const [lastSession, setLastSession] = useState(null); // { when, diseased, healthy, topLabel, topConf }
  const [refreshTick, setRefreshTick] = useState(0);

  // Session analytics: only completed scans dispatch this event.
  useEffect(() => {
    const handler = (event) => {
      const rawResult = event && event.detail;
      setSessionScans(n => n + 1);
      if (rawResult && typeof rawResult === 'object') {
        const data = rawResult.data || {};
        setLastSession({
          when: new Date().toISOString(),
          crop: typeof data.crop === 'string' ? data.crop : null,
          disease: typeof data.disease === 'string' ? data.disease : null,
          confidence: typeof data.confidence === 'number' ? data.confidence : null,
          isHealthy: Boolean(data.is_healthy),
        });
      } else {
        setLastSession(null);
      }
      // Signed-in scans are saved server-side: refetch so the saved-prediction
      // stats include the new scan without a page reload.
      if (isLoggedIn) setRefreshTick(t => t + 1);
    };
    window.addEventListener('agriscan:scan-complete', handler);
    return () => window.removeEventListener('agriscan:scan-complete', handler);
  }, [isLoggedIn]);

  // One bounded fetch per auth state — no polling.
  useEffect(() => {
    if (isRestoring) return;
    if (!isLoggedIn) {
      setHistory(null);
      setStatus('ready');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    (async () => {
      const first = await getPredictions({ page: 1, pageSize: PAGE_SIZE });
      if (cancelled) return;
      if (!first || !Array.isArray(first.data)) {
        setStatus('error');
        return;
      }
      // One extra page when the first is full, so small histories get complete
      // coverage for the distribution while the work stays bounded.
      let docs = first.data;
      if (first.data.length === PAGE_SIZE && first.total_pages > 1) {
        const second = await getPredictions({ page: 2, pageSize: PAGE_SIZE });
        if (!cancelled && second && Array.isArray(second.data)) {
          docs = first.data.concat(second.data);
        }
      }
      if (cancelled) return;
      setHistory(docs);
      setStatus('ready');
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, isRestoring, refreshTick]);

  const stats = useMemo(() => {
    const docs = history || [];
    const total = docs.length;
    const healthy = docs.filter(d => d.is_healthy).length;
    const diseased = total - healthy;

    const byClass = new Map();
    docs.forEach(d => {
      const key = d.class_name || `${d.crop || 'Unknown'} — ${d.disease || 'Unknown'}`;
      const entry = byClass.get(key) || { count: 0, healthy: Boolean(d.is_healthy) };
      entry.count += 1;
      byClass.set(key, entry);
    });
    const distribution = [...byClass.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 5);

    const latest = docs.length
      ? docs.reduce((acc, d) => {
        const t = new Date(d.created_at).getTime();
        return Number.isFinite(t) && (!acc || t > acc) ? t : acc;
      }, null)
      : null;

    return { total, healthy, diseased, distribution, latest };
  }, [history]);

  const hasHistory = isLoggedIn && history && history.length > 0;

  return (
    <div className="py-12 md:py-14">
      <SectionHeader
        label="Crop insights"
        title="Field Analytics"
        description="Insights from this session's scans and your saved prediction history — class distribution, health trends and detection totals."
        action={<span className={`pill ${isLoggedIn ? 'pill-success' : ''}`}>{isLoggedIn ? 'YOUR DATA' : 'SESSION ONLY'}</span>}
      />

      {status === 'loading' && (
        <p className="meta-text" role="status">Loading analytics…</p>
      )}

      {status === 'error' && (
        <div className="agri-card p-4">
          <p className="text-sm" style={{ color: 'var(--warning)', fontWeight: 600 }}>
            Could not load analytics. Please try again later.
          </p>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className={`grid grid-cols-2 gap-3 ${hasHistory ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
            <StatCard label="Session Scans" value={String(sessionScans)} />
            {hasHistory && (
              <>
                <StatCard label="Saved Predictions" value={String(stats.total)} />
                <StatCard label="Healthy" value={String(stats.healthy)} tone="var(--success)" />
                <StatCard label="Diseased" value={String(stats.diseased)} tone="var(--danger)" />
              </>
            )}
            {!hasHistory && (
              <StatCard
                label="Latest Scan"
                value={lastSession ? formatWhen(lastSession.when) : '—'}
              />
            )}
            {!hasHistory && (
              <div className="col-span-2 sm:col-span-1">
                <StatCard
                  label="Sign In"
                  value="For history stats"
                  tone="var(--muted-foreground)"
                />
              </div>
            )}
          </div>

          {hasHistory && stats.distribution.length > 0 && (
            <div className="agri-card p-5 mt-4">
              <div className="field-label" style={{ marginBottom: '14px' }}>
                Class Distribution
              </div>
              <div className="flex flex-col gap-3">
                {stats.distribution.map(([name, info]) => {
                  const pct = stats.total > 0 ? Math.round((info.count / stats.total) * 100) : 0;
                  const color = info.healthy ? 'var(--success)' : 'var(--danger)';
                  return (
                    <button
                      key={name}
                      type="button"
                      className="text-left w-full"
                      style={{ cursor: typeof onDetectionSelect === 'function' ? 'pointer' : 'default', background: 'transparent', border: 0, padding: 0 }}
                      onClick={() => typeof onDetectionSelect === 'function' && onDetectionSelect(null)}
                      title={info.healthy ? 'Healthy class' : 'Disease class'}
                    >
                      <div className="flex items-center justify-between gap-3 mb-1.5 min-w-0">
                        <span className="min-w-0 break-words" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '12.5px', color: 'var(--foreground)', fontWeight: 550 }}>
                          {name.replace(/_/g, ' ')}
                        </span>
                        <span className="field-value shrink-0" style={{ fontSize: '11px', color }}>
                          {info.count} · {pct}%
                        </span>
                      </div>
                      <div style={{ height: '6px', background: 'var(--secondary)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', width: `${pct}%`,
                          background: color, borderRadius: '999px',
                          transition: 'width 0.6s ease',
                        }} />
                      </div>
                    </button>
                  );
                })}
              </div>
              {stats.latest && (
                <p className="meta-text mt-4" style={{ fontSize: '11.5px' }}>
                  Last saved scan: {formatWhen(new Date(stats.latest).toISOString())}
                </p>
              )}
            </div>
          )}

          {!isLoggedIn && (
            <p className="meta-text mt-4">
              Sign in to see analytics for your saved prediction history.
            </p>
          )}
        </>
      )}
    </div>
  );
}
