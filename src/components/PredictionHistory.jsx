// Saved predictions for the signed-in user (GET /api/v1/predictions).
// States: restoring / signed out / loading / empty / error / list; details
// expand inline instead of in a modal.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getPredictions, getPredictionById } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthPanel from './AuthPanel';

const PAGE_SIZE = 5;

const statusTone = (isHealthy) => (isHealthy
  ? { color: 'var(--success)', border: 'var(--brand-line)', bg: 'var(--success-soft)' }
  : { color: 'var(--danger)', border: 'var(--danger-line)', bg: 'var(--danger-soft)' });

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
        className="field-label shrink-0"
        style={{ color: 'var(--muted-foreground)', fontFamily: "'DM Sans', sans-serif", fontWeight: 700, fontSize: '10px', letterSpacing: '0.1em' }}
      >
        {label.toUpperCase()}
      </span>
      <span
        className="text-sm text-right sm:text-left break-all"
        style={{ color: 'var(--foreground)', ...(mono ? { fontFamily: "'JetBrains Mono', monospace", fontSize: '12px', wordBreak: 'break-all' } : {}) }}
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
    ? { color: 'var(--muted-foreground)', border: 'var(--border)', bg: 'var(--surface-soft)' }
    : statusTone(item.is_healthy);

  return (
    <div className="agri-card mb-3 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-700" style={{ color: 'var(--foreground)', fontSize: '1.05rem' }}>
              {item.crop || '—'}
            </span>
            <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>·</span>
            <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>{item.disease || '—'}</span>
          </div>
          <div className="meta-text mt-0.5" style={{ fontSize: '11.5px' }}>
            {formatDate(item.created_at)}
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="text-right">
            <div className="font-display font-700" style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>
              {typeof item.confidence === 'number' ? `${item.confidence.toFixed(1)}%` : '—'}
            </div>
            <div className="field-label" style={{ fontSize: '9px', textAlign: 'right' }}>
              CONF
            </div>
          </div>

          <span
            className="pill"
            style={{ color: tone.color, borderColor: tone.border, background: tone.bg }}
          >
            {undetected ? 'NO DETECTION' : item.is_healthy ? 'HEALTHY' : 'DISEASED'}
          </span>

          <button
            type="button"
            onClick={() => onToggle(item.id)}
            aria-expanded={expanded}
            className="btn btn-secondary"
            style={{ padding: '7px 12px', fontSize: '11px', letterSpacing: '0.04em' }}
          >
            {expanded ? 'HIDE' : 'VIEW DETAILS'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-4 border-t" style={{ borderColor: 'var(--border)', background: 'var(--surface-soft)' }}>
          {loadingDetails ? (
            <p className="meta-text">Loading details…</p>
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
            <p className="text-sm" style={{ color: 'var(--warning)', fontWeight: 600 }}>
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

  // A completed scan is saved for signed-in users: reload the first page so
  // the new row appears at once instead of on the next page reload.
  useEffect(() => {
    if (!isLoggedIn) return undefined;
    const onScanComplete = () => {
      resetDetails();
      setPage(1);
      loadPage(1);
    };
    window.addEventListener('agriscan:scan-complete', onScanComplete);
    return () => window.removeEventListener('agriscan:scan-complete', onScanComplete);
  }, [isLoggedIn, loadPage, resetDetails]);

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
    <div className="py-12 md:py-14">
      <div className="section-head">
        <div className="section-head-row">
          <div>
            <span className="eyebrow">Your records</span>
            <h2 className="section-title">Prediction History</h2>
          </div>
          {pagination && (
            <span className="pill pill-success">{pagination.total} RECORDS</span>
          )}
        </div>
      </div>

      <AuthPanel />

      {status === 'signedOut' && (
        <div className="agri-card p-6 text-center">
          <p className="font-display font-700 mb-1" style={{ color: 'var(--foreground)', fontSize: '1.15rem' }}>
            Sign in to view your prediction history.
          </p>
          <p className="meta-text">
            Your scans are saved and listed here once you are logged in.
          </p>
        </div>
      )}

      {status === 'loading' && (
        <p className="meta-text" role="status">Loading history…</p>
      )}

      {status === 'error' && (
        <div className="agri-card p-4">
          <p className="text-sm" style={{ color: 'var(--warning)', fontWeight: 600 }}>
            Could not load prediction history. Please try again later.
          </p>
          <button
            type="button"
            onClick={() => loadPage(page)}
            className="btn btn-secondary mt-3"
            style={{ padding: '7px 12px', fontSize: '11px' }}
          >
            RETRY
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {history.length === 0 ? (
            <div className="agri-card p-6 text-center">
              <p className="font-display font-700 mb-1" style={{ color: 'var(--foreground)', fontSize: '1.15rem' }}>
                No predictions yet.
              </p>
              <p className="meta-text">
                Run your first crop scan to see results here.
              </p>
              <button
                type="button"
                onClick={() => document.getElementById('image-scanner')?.scrollIntoView({ behavior: 'smooth' })}
                className="btn btn-primary mt-4 font-display"
                style={{ padding: '9px 16px', fontSize: '12px', letterSpacing: '0.06em' }}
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
                    className="btn btn-secondary"
                    style={{ padding: '7px 12px', fontSize: '11px', opacity: page <= 1 ? 0.4 : 1 }}
                  >
                    ← PREV
                  </button>
                  <span className="field-value" style={{ fontSize: '11px', color: 'var(--muted-foreground)', fontWeight: 500 }}>
                    PAGE {page} / {pagination.total_pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToPage(page + 1)}
                    disabled={page >= pagination.total_pages}
                    className="btn btn-secondary"
                    style={{ padding: '7px 12px', fontSize: '11px', opacity: page >= pagination.total_pages ? 0.4 : 1 }}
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
