// Saved predictions for the signed-in user (GET /api/v1/predictions).
// States: restoring / signed out / loading / empty / error / list; details
// expand inline instead of in a modal.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getPredictions, getPredictionById } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthPanel from './AuthPanel';

const PAGE_SIZE = 5;

const statusTone = (isHealthy) => (isHealthy
  ? { color: 'var(--neon-green)', border: 'rgba(57,255,20,0.3)', bg: 'rgba(57,255,20,0.1)' }
  : { color: 'var(--neon-red)', border: 'rgba(255,48,48,0.3)', bg: 'rgba(255,48,48,0.1)' });

const formatDate = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
};

function Detail({ label, value, mono = false }) {
  return (
    <div className="flex justify-between sm:justify-start sm:gap-3">
      <span
        className="text-xs shrink-0"
        style={{ color: 'var(--icon-muted)', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.06em' }}
      >
        {label.toUpperCase()}
      </span>
      <span
        className="text-sm text-right sm:text-left break-all"
        style={{ color: 'var(--term-text-mid)', ...(mono ? { fontFamily: 'JetBrains Mono, monospace' } : {}) }}
      >
        {value || '—'}
      </span>
    </div>
  );
}

function HistoryRow({ item, details, onToggle, expanded, loadingDetails }) {
  // The model abstained: neither healthy nor diseased. Older rows have no
  // `detected` field.
  const undetected = item.detected === false
  const tone = undetected
    ? { color: 'var(--icon-muted)', border: 'rgba(107,155,107,0.3)', bg: 'rgba(107,155,107,0.1)' }
    : statusTone(item.is_healthy);

  return (
    <div className="agri-card mb-3 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-700" style={{ color: 'var(--term-text)' }}>
              {item.crop || '—'}
            </span>
            <span className="text-xs" style={{ color: 'var(--icon-muted)' }}>·</span>
            <span className="text-sm" style={{ color: 'var(--term-text-mid)' }}>{item.disease || '—'}</span>
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--icon-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
            {formatDate(item.created_at)}
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="text-right">
            <div className="font-display font-700" style={{ color: 'var(--neon-green)' }}>
              {typeof item.confidence === 'number' ? `${item.confidence.toFixed(1)}%` : '—'}
            </div>
            <div
              className="text-[10px]"
              style={{ color: 'var(--icon-muted)', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.08em' }}
            >
              CONF
            </div>
          </div>

          <span
            className="px-2 py-0.5 rounded text-[10px] font-600"
            style={{
              color: tone.color,
              border: `1px solid ${tone.border}`,
              background: tone.bg,
              fontFamily: 'JetBrains Mono, monospace',
              letterSpacing: '0.08em',
            }}
          >
            {undetected ? 'NO DETECTION' : item.is_healthy ? 'HEALTHY' : 'DISEASED'}
          </span>

          <button
            type="button"
            onClick={() => onToggle(item.id)}
            className="px-3 py-1.5 rounded text-xs font-600 transition-all duration-200"
            style={{ border: '1px solid rgba(57,255,20,0.3)', color: 'var(--neon-green)', letterSpacing: '0.06em' }}
          >
            {expanded ? 'HIDE' : 'VIEW DETAILS'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t" style={{ borderColor: 'var(--neon-green-dim)' }}>
          {loadingDetails ? (
            <p className="text-sm" style={{ color: 'var(--icon-muted)' }}>Loading details…</p>
          ) : details ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <Detail label="Crop" value={details.crop} />
              <Detail label="Disease" value={details.disease} />
              <Detail
                label="Confidence"
                value={typeof details.confidence === 'number' ? `${details.confidence.toFixed(1)}%` : '—'}
              />
              <Detail label="Recorded" value={formatDate(details.created_at)} />
              <Detail label="Class" value={details.class_name} />
              <Detail label="Prediction ID" value={details.id} mono />
              <Detail
                label="Inference time"
                value={typeof details.inference_time_ms === 'number'
                  ? `${details.inference_time_ms.toFixed(1)} ms`
                  : '—'}
              />
            </div>
          ) : (
            <p className="text-sm" style={{ color: 'var(--neon-orange)' }}>
              Details could not be loaded. Try again later.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function PredictionHistory() {
  const { isLoggedIn, isRestoring } = useAuth();
  const [history, setHistory] = useState(null); // null = not fetched yet
  const [status, setStatus] = useState('idle'); // idle | loading | ready | error
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  // Guards against stale responses: rapid toggles or page changes must not
  // let an older detail/list response overwrite the current view.
  const expandedIdRef = useRef(null);
  const detailRequestRef = useRef(0);
  const pageRequestRef = useRef(0);

  const resetDetails = useCallback(() => {
    detailRequestRef.current += 1;
    expandedIdRef.current = null;
    setExpandedId(null);
    setDetails(null);
    setLoadingDetails(false);
  }, []);

  const loadPage = useCallback(async (p) => {
    const requestId = ++pageRequestRef.current;
    setStatus('loading');
    const result = await getPredictions({ page: p, pageSize: PAGE_SIZE });
    if (requestId !== pageRequestRef.current) return;
    if (!result || !Array.isArray(result.data)) {
      setStatus('error');
      return;
    }
    setHistory(result.data);
    setPagination(result);
    setStatus('ready');
  }, []);

  useEffect(() => {
    if (isRestoring) return;
    if (!isLoggedIn) {
      pageRequestRef.current += 1;
      resetDetails();
      setPage(1);
      setHistory(null);
      setPagination(null);
      setStatus('signedOut');
      return;
    }
    resetDetails();
    setPage(1);
    loadPage(1);
  }, [isLoggedIn, isRestoring, loadPage, resetDetails]);

  const handleToggle = useCallback(async (id) => {
    const requestId = ++detailRequestRef.current;
    if (expandedIdRef.current === id) {
      expandedIdRef.current = null;
      setExpandedId(null);
      setDetails(null);
      setLoadingDetails(false);
      return;
    }
    expandedIdRef.current = id;
    setExpandedId(id);
    setDetails(null);
    setLoadingDetails(true);
    const detail = await getPredictionById(id);
    if (requestId !== detailRequestRef.current) return;
    setLoadingDetails(false);
    setDetails(detail && detail.data ? detail.data : null);
  }, []);

  const goToPage = useCallback((p) => {
    resetDetails();
    setPage(p);
    loadPage(p);
  }, [loadPage, resetDetails]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <h2 className="font-display font-700 tracking-widest" style={{ fontSize: '28px', color: 'var(--term-text)' }}>
          PREDICTION HISTORY
        </h2>
        {pagination && (
          <span
            className="px-2 py-0.5 rounded text-[10px]"
            style={{
              border: '1px solid rgba(57,255,20,0.3)',
              color: 'var(--neon-green)',
              background: 'rgba(57,255,20,0.1)',
              fontFamily: 'JetBrains Mono, monospace',
              letterSpacing: '0.08em',
            }}
          >
            {pagination.total} RECORDS
          </span>
        )}
      </div>

      <AuthPanel />

      {status === 'signedOut' && (
        <div className="agri-card p-6 text-center">
          <p className="font-display font-700 mb-1" style={{ color: 'var(--term-text)' }}>
            Sign in to view your prediction history.
          </p>
          <p className="text-sm" style={{ color: 'var(--icon-muted)' }}>
            Your scans are saved and listed here once you are logged in.
          </p>
        </div>
      )}

      {status === 'loading' && (
        <p className="text-sm" style={{ color: 'var(--icon-muted)' }}>Loading history…</p>
      )}

      {status === 'error' && (
        <div className="agri-card p-4">
          <p className="text-sm" style={{ color: 'var(--neon-orange)' }}>
            Could not load prediction history. Please try again later.
          </p>
          <button
            type="button"
            onClick={() => loadPage(page)}
            className="mt-3 px-3 py-1.5 rounded text-xs font-600"
            style={{ border: '1px solid rgba(57,255,20,0.3)', color: 'var(--neon-green)' }}
          >
            RETRY
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {history.length === 0 ? (
            <div className="agri-card p-6 text-center">
              <p className="font-display font-700 mb-1" style={{ color: 'var(--term-text)' }}>
                No predictions yet.
              </p>
              <p className="text-sm" style={{ color: 'var(--icon-muted)' }}>
                Run your first crop scan to see results here.
              </p>
              <button
                type="button"
                onClick={() => document.getElementById('image-scanner')?.scrollIntoView({ behavior: 'smooth' })}
                className="mt-4 px-4 py-2 rounded font-display font-700 tracking-widest text-xs"
                style={{ background: 'var(--neon-green)', color: 'var(--on-neon)', letterSpacing: '0.1em' }}
              >
                START SCAN
              </button>
            </div>
          ) : (
            <>
              {history.map((item) => (
                <HistoryRow
                  key={item.id}
                  item={item}
                  details={expandedId === item.id ? details : null}
                  onToggle={handleToggle}
                  expanded={expandedId === item.id}
                  loadingDetails={loadingDetails}
                />
              ))}
              {pagination && pagination.total_pages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <button
                    type="button"
                    onClick={() => goToPage(page - 1)}
                    disabled={page <= 1}
                    className="px-3 py-1.5 rounded text-xs font-600"
                    style={{
                      border: '1px solid rgba(57,255,20,0.3)',
                      color: 'var(--neon-green)',
                      opacity: page <= 1 ? 0.4 : 1,
                    }}
                  >
                    ← PREV
                  </button>
                  <span className="text-xs" style={{ color: 'var(--icon-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                    PAGE {page} / {pagination.total_pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToPage(page + 1)}
                    disabled={page >= pagination.total_pages}
                    className="px-3 py-1.5 rounded text-xs font-600"
                    style={{
                      border: '1px solid rgba(57,255,20,0.3)',
                      color: 'var(--neon-green)',
                      opacity: page >= pagination.total_pages ? 0.4 : 1,
                    }}
                  >
                    NEXT →
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
