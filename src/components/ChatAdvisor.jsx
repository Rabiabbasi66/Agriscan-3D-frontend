// Disease Advisor: RAG chat panel over the backend /api/v1/chat endpoint.
//
// - Needs a login (the same account as Prediction History).
// - The "Ask about this result" button on a scan report fires
//   'agriscan:ask-advisor' with the saved prediction_id; this panel attaches
//   that scan to the next questions.
// - Answers list their sources. Errors show a clear message and a Retry button:
//   401 -> sign in again, 429 -> wait and retry, 503 -> advisor busy.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { chatWithAdvisor } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ADVISOR_LANGS,
  advisorDir,
  advisorFontFamily,
  advisorT,
  loadAdvisorLang,
  normalizeLang,
  saveAdvisorLang,
} from './advisorI18n';

const MAX_MESSAGE_CHARS = 1000;

const MONO_LABEL = {
  fontFamily: "'DM Sans', sans-serif",
  fontSize: '10px',
  fontWeight: 700,
  color: 'var(--muted-foreground)',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
};

const EXAMPLE_QUESTIONS = {
  en: [
    'What does the confidence score mean?',
    'How do I prevent early blight on tomato?',
    'How do I read a brown spot on a potato leaf?',
  ],
  ur: [
    'confidence score کا کیا مطلب ہے؟',
    'ٹماٹر میں early blight کیسے روکیں؟',
    'آلو کے پتے پر بھورے دھبوں کا کیا مطلب ہے؟',
  ],
};

let nextMessageId = 0;
const makeId = () => `msg-${++nextMessageId}`;

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function errorText(err) {
  if (err?.code === 'CHAT_RATE_LIMIT') {
    const base = err.message || 'Too many messages. Please wait a moment and try again.';
    return err.retryAfter ? `${base} You can try again in about ${err.retryAfter} seconds.` : base;
  }
  return err?.message || 'Something went wrong. Please try again.';
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block rounded-full animate-bounce"
          style={{
            width: 6,
            height: 6,
            background: 'var(--primary)',
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
    </span>
  );
}

function Sources({ sources, lang = 'en' }) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  return (
    <div className="mt-2">
      <div style={MONO_LABEL}>{advisorT(lang, 'sourcesLabel')}</div>
      <ul className="mt-1 flex flex-col gap-1" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {sources.map((s) => (
          <li key={s.url || s.title} style={{ minWidth: 0 }}>
            {s.url ? (
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex flex-wrap items-baseline gap-x-1.5"
                style={{
                  fontFamily: advisorFontFamily(lang),
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--primary)',
                  textDecoration: 'underline',
                  textUnderlineOffset: '2px',
                  overflowWrap: 'anywhere',
                }}
              >
                <span>{s.title}</span>
                <span style={{ color: 'var(--muted-foreground)', fontWeight: 500, fontSize: '11px' }}>
                  {domainOf(s.url)} ↗
                </span>
              </a>
            ) : (
              <span
                style={{
                  fontFamily: advisorFontFamily(lang),
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--muted-foreground)',
                }}
              >
                {s.title}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ChatAdvisor() {
  const { isLoggedIn, isRestoring, user } = useAuth();
  // Answer language: English or Urdu script. Remembered per browser; the
  // backend is told which language to answer in on every request.
  const [lang, setLang] = useState(loadAdvisorLang);
  const t = useCallback((key) => advisorT(lang, key), [lang]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null); // { message, code, retryAfter }
  const [lastAttempt, setLastAttempt] = useState(null); // { text, history, predictionId }
  const [attached, setAttached] = useState(null); // { predictionId, label }

  const logRef = useRef(null);
  const inputRef = useRef(null);
  const requestRef = useRef(0);

  // Leave the panel clean when the session ends.
  useEffect(() => {
    if (isLoggedIn) return;
    requestRef.current += 1;
    setMessages([]);
    setError(null);
    setLastAttempt(null);
    setSending(false);
  }, [isLoggedIn]);

  // "Ask about this result" from the scan report attaches the saved scan.
  useEffect(() => {
    const onAsk = (event) => {
      const predictionId = event?.detail?.predictionId;
      if (typeof predictionId !== 'string' || !predictionId) return;
      setAttached({
        predictionId,
        label: typeof event.detail.label === 'string' ? event.detail.label : '',
      });
      setError(null);
      inputRef.current?.focus();
    };
    window.addEventListener('agriscan:ask-advisor', onAsk);
    return () => window.removeEventListener('agriscan:ask-advisor', onAsk);
  }, []);

  // Keep the newest message in view on phones and desktop.
  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, sending, error]);

  const runQuestion = useCallback(async ({ text, history, predictionId }) => {
    const requestId = ++requestRef.current;
    setSending(true);
    setError(null);
    try {
      const result = await chatWithAdvisor({ message: text, predictionId, history, language: lang });
      if (requestId !== requestRef.current) return;
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: 'assistant',
          content: result.answer,
          sources: result.sources,
          usedPrediction: result.usedPrediction,
        },
      ]);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError({
        // Client-side failures (session expiry, network) have no backend text;
        // show them in the selected language. Backend errors (429/503/422)
        // already arrive localised because `language` is sent with the request.
        message: err?.code === 'CHAT_NETWORK'
          ? advisorT(lang, 'networkError')
          : err?.code === 'SESSION_EXPIRED'
            ? advisorT(lang, 'sessionExpiredMsg')
            : errorText(err),
        code: err?.code || 'CHAT_ERROR',
        retryAfter: err?.retryAfter || null,
      });
    } finally {
      if (requestId === requestRef.current) setSending(false);
    }
  }, [lang]);

  const changeLang = useCallback((next) => {
    const value = normalizeLang(next);
    setLang(value);
    saveAdvisorLang(value);
  }, []);

  const send = useCallback((rawText) => {
    const text = String(rawText ?? '').trim();
    if (!text || sending) return;
    const predictionId = attached?.predictionId || null;
    // Earlier turns only: errors are not part of the conversation history.
    const history = messages
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { id: makeId(), role: 'user', content: text }]);
    setInput('');
    setLastAttempt({ text, history, predictionId });
    runQuestion({ text, history, predictionId });
  }, [attached, messages, runQuestion, sending]);

  const retry = useCallback(() => {
    if (!lastAttempt || sending) return;
    const predictionId = attached?.predictionId || lastAttempt.predictionId || null;
    runQuestion({ text: lastAttempt.text, history: lastAttempt.history, predictionId });
  }, [attached, lastAttempt, runQuestion, sending]);

  const handleSubmit = (event) => {
    event.preventDefault();
    send(input);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(input);
    }
  };

  return (
    <div className="py-12 md:py-14">
      <div className="section-head">
        <span className="eyebrow">{t('eyebrow')}</span>
        <h2 className="section-title">{t('title')}</h2>
        <p className="section-lead">{t('lead')}</p>
      </div>

      {isRestoring && (
        <p className="meta-text mb-4" role="status">{t('restoring')}</p>
      )}

      {!isRestoring && !isLoggedIn && (
        <div className="agri-card p-6 text-center" style={{ border: '1px solid var(--border)' }}>
          <p className="font-display font-700 mb-1" style={{ color: 'var(--foreground)', fontSize: '1.1rem' }}>
            {t('signedOutTitle')}
          </p>
          <p className="meta-text" style={{ lineHeight: 1.6 }}>
            {t('signedOutBody')}
          </p>
          <a
            href="#prediction-history"
            className="btn btn-secondary inline-flex mt-4"
            style={{ padding: '8px 14px', fontSize: '11px' }}
          >
            {t('goToSignIn')}
          </a>
        </div>
      )}

      {isLoggedIn && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <div
            className="lg:col-span-3 agri-card p-4 md:p-5"
            style={{ border: '1px solid var(--brand-line)' }}
            dir={advisorDir(lang)}
            lang={lang}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="field-label" style={{ color: 'var(--primary)' }}>{t('chatLabel')}</span>
              <span className="meta-text" style={{ fontSize: '10.5px' }}>
                {user?.email ? user.email : t('signedIn')}
              </span>
            </div>

            {/* Answer-language switch: English or Urdu script (RTL). */}
            <div
              role="group"
              aria-label={t('langLabel')}
              className="flex rounded-lg mb-3"
              style={{ border: '1px solid var(--border)', overflow: 'hidden', width: 'fit-content' }}
            >
              {ADVISOR_LANGS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeLang(value)}
                  aria-pressed={lang === value}
                  className="px-3 py-1.5"
                  style={{
                    fontFamily: value === 'ur' ? advisorFontFamily('ur') : "'DM Sans', sans-serif",
                    fontSize: '12px',
                    fontWeight: 700,
                    background: lang === value ? 'var(--brand-soft)' : 'transparent',
                    color: lang === value ? 'var(--primary)' : 'var(--muted-foreground)',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {value === 'ur' ? 'اردو' : 'English'}
                </button>
              ))}
            </div>

            <div
              ref={logRef}
              role="log"
              aria-live="polite"
              aria-label={t('questionLabel')}
              className="flex flex-col gap-3 rounded-lg p-3"
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                minHeight: '200px',
                maxHeight: '420px',
                overflowY: 'auto',
              }}
            >
              {messages.length === 0 && !sending && !error && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-sm" style={{ color: 'var(--card-foreground)', lineHeight: lang === 'ur' ? 1.9 : 1.6, fontFamily: advisorFontFamily(lang) }}>
                    {t('hello')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLE_QUESTIONS[lang].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => send(q)}
                        disabled={sending}
                        className="text-left rounded-full transition-all duration-150"
                        style={{
                          padding: '7px 12px',
                          fontFamily: advisorFontFamily(lang),
                          fontSize: '11.5px',
                          fontWeight: 600,
                          color: 'var(--foreground)',
                          background: 'var(--card)',
                          border: '1px solid var(--border)',
                          cursor: sending ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col"
                  style={{ alignItems: m.role === 'user' ? 'flex-end' : 'flex-start' }}
                >
                  {m.role === 'assistant' && (
                    <span style={{ ...MONO_LABEL, marginBottom: '4px' }}>
                      {t('advisorLabel')}{m.usedPrediction ? ` · ${t('advisorLabelScan')}` : ''}
                    </span>
                  )}
                  <div
                    style={{
                      maxWidth: m.role === 'user' ? '88%' : '94%',
                      padding: '9px 12px',
                      borderRadius: '12px',
                      background: m.role === 'user' ? 'var(--primary)' : 'var(--card)',
                      color: m.role === 'user' ? 'var(--primary-foreground)' : 'var(--card-foreground)',
                      border: m.role === 'user' ? '1px solid var(--primary)' : '1px solid var(--border)',
                      fontFamily: advisorFontFamily(lang),
                      fontSize: '13.5px',
                      lineHeight: lang === 'ur' ? 1.9 : 1.6,
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {m.content}
                    {m.role === 'assistant' && <Sources sources={m.sources} lang={lang} />}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex flex-col" style={{ alignItems: 'flex-start' }}>
                  <span style={{ ...MONO_LABEL, marginBottom: '4px' }}>{t('advisorLabel')}</span>
                  <div
                    role="status"
                    className="inline-flex items-center gap-2"
                    style={{
                      padding: '9px 12px',
                      borderRadius: '12px',
                      background: 'var(--card)',
                      border: '1px solid var(--border)',
                      color: 'var(--muted-foreground)',
                      fontFamily: advisorFontFamily(lang),
                      fontSize: '12.5px',
                    }}
                  >
                    <TypingDots />
                    {t('typingText')}
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-lg p-3"
                style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger-line)' }}
              >
                <div style={{ ...MONO_LABEL, color: 'var(--danger)' }}>
                  {error.code === 'SESSION_EXPIRED'
                    ? t('errorSessionExpired')
                    : error.code === 'CHAT_RATE_LIMIT'
                      ? t('errorRateLimit')
                      : error.code === 'CHAT_BUSY'
                        ? t('errorBusy')
                        : t('errorGeneric')}
                </div>
                <p className="text-sm mt-1" style={{ color: 'var(--foreground)', lineHeight: 1.55 }}>
                  {error.message}
                </p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {error.code !== 'SESSION_EXPIRED' && (
                    <button
                      type="button"
                      onClick={retry}
                      disabled={sending || !lastAttempt}
                      className="btn btn-secondary"
                      style={{ padding: '7px 13px', fontSize: '11px' }}
                    >
                      {t('retry')}
                    </button>
                  )}
                  {error.code === 'SESSION_EXPIRED' && (
                    <a
                      href="#prediction-history"
                      className="btn btn-primary inline-flex"
                      style={{ padding: '7px 13px', fontSize: '11px' }}
                    >
                      {t('signIn')}
                    </a>
                  )}
                </div>
              </div>
            )}

            {attached && (
              <div
                className="mt-3 flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                style={{ background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' }}
              >
                <span className="min-w-0" style={{ fontFamily: advisorFontFamily(lang), fontSize: '11.5px', color: 'var(--foreground)' }}>
                  <span style={{ ...MONO_LABEL, display: 'block' }}>{t('attachedLabel')}</span>
                  <span className="truncate block" style={{ fontWeight: 600 }}>{attached.label || t('attachedFallback')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAttached(null)}
                  aria-label={t('removeAttached')}
                  className="shrink-0 rounded-full"
                  style={{
                    width: 28,
                    height: 28,
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    color: 'var(--muted-foreground)',
                    cursor: 'pointer',
                    fontSize: '14px',
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
              <label htmlFor="advisor-message" className="sr-only">{t('questionLabel')}</label>
              <textarea
                id="advisor-message"
                ref={inputRef}
                rows={2}
                value={input}
                maxLength={MAX_MESSAGE_CHARS}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('placeholder')}
                disabled={sending}
                className="flex-1 rounded-lg resize-none"
                style={{
                  padding: '10px 12px',
                  minHeight: '46px',
                  background: 'var(--card)',
                  color: 'var(--foreground)',
                  border: '1px solid var(--border)',
                  fontFamily: advisorFontFamily(lang),
                  fontSize: '13.5px',
                  lineHeight: lang === 'ur' ? 1.8 : 1.5,
                }}
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="font-display font-700 rounded-lg"
                style={{
                  padding: '10px 16px',
                  minHeight: '46px',
                  fontSize: '12.5px',
                  letterSpacing: '0.05em',
                  background: sending || !input.trim() ? 'var(--surface-soft)' : 'var(--primary)',
                  color: sending || !input.trim() ? 'var(--muted-foreground)' : 'var(--primary-foreground)',
                  border: `1px solid ${sending || !input.trim() ? 'var(--border)' : 'var(--primary)'}`,
                  cursor: sending || !input.trim() ? 'not-allowed' : 'pointer',
                }}
              >
                {sending ? t('askingButton') : t('askButton')}
              </button>
            </form>
            <p className="meta-text mt-2" style={{ fontSize: '10.5px' }}>
              {t('enterHint')} · {input.length}/{MAX_MESSAGE_CHARS}
            </p>
          </div>

          <div className="lg:col-span-2 agri-card p-4 md:p-5" style={{ border: '1px solid var(--border)', alignSelf: 'start' }} dir={advisorDir(lang)} lang={lang}>
            <span className="field-label" style={{ color: 'var(--primary)' }}>{t('howTitle')}</span>
            <ul className="mt-3 flex flex-col gap-2.5">
              {(Array.isArray(t('howPoints')) ? t('howPoints') : []).map((line) => (
                <li key={line} className="flex gap-2 text-sm" style={{ color: 'var(--card-foreground)', lineHeight: lang === 'ur' ? 1.8 : 1.55, fontFamily: advisorFontFamily(lang) }}>
                  <span style={{ color: 'var(--primary)', lineHeight: 1.4 }}>▸</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="meta-text mt-3" style={{ lineHeight: lang === 'ur' ? 1.9 : 1.6, fontFamily: advisorFontFamily(lang) }}>
              {t('privacyNote')}
            </p>
            <p className="meta-text mt-2" style={{ lineHeight: lang === 'ur' ? 1.9 : 1.6, fontSize: '10.5px', fontFamily: advisorFontFamily(lang) }}>
              {t('disclaimer')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
