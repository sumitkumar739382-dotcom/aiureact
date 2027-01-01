import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { TURNSTILE_SITE_KEY } from '../config';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, isTurnstileConfigured, submitBugReport } from '../services/api';
import {
  OFFLINE_SAVED_NOTICE,
  enqueueOfflineItem,
  generateClientRequestId,
  isLikelyOfflineError,
} from '../services/offlineQueue';
import { Modal } from './ui';

export function BugReportModal({
  open,
  onClose,
  currentPath,
}: {
  open: boolean;
  onClose: () => void;
  currentPath: string;
}) {
  const { isOnline, showToast } = useApp();
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [pageUrl, setPageUrl] = useState(currentPath || '/');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const turnstileRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const renderWidget = useCallback(() => {
    if (!open || !isTurnstileConfigured() || !isSupabaseConfigured()) return;
    if (window.turnstile && turnstileRef.current && !widgetIdRef.current) {
      widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
      return;
    }

    setPageUrl(currentPath || '/');
    setError('');

    if (!isTurnstileConfigured() || !isSupabaseConfigured()) return;

    const timer = window.setTimeout(() => {
      if (window.turnstile) {
        renderWidget();
        return;
      }
      let script = document.querySelector<HTMLScriptElement>('script[data-turnstile="1"]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.turnstile = '1';
        document.head.appendChild(script);
      }
      script.addEventListener('load', renderWidget, { once: true });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [open, currentPath, renderWidget]);

  const resetCaptcha = () => {
    setTurnstileToken('');
    if (widgetIdRef.current && window.turnstile?.reset) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanSummary = summary.trim();
    const cleanDesc = description.trim();
    if (cleanSummary.length < 3) {
      setError('Please enter a short summary (at least 3 characters).');
      return;
    }
    if (cleanDesc.length < 10) {
      setError('Please describe what went wrong (at least 10 characters).');
      return;
    }
    const deviceInfo =
      typeof navigator !== 'undefined' && navigator.userAgent
        ? navigator.userAgent.slice(0, 300)
        : '';
    const clientRequestId = generateClientRequestId();
    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'bug_report',
        label: `Bug: ${cleanSummary}`,
        clientRequestId,
        payload: {
          summary: cleanSummary,
          description: cleanDesc,
          pageUrl: pageUrl.trim() || '/',
          reporterName: reporterName.trim(),
          reporterContact: reporterContact.trim(),
          deviceInfo,
        },
      });
      setSummary('');
      setDescription('');
      setReporterName('');
      setReporterContact('');
      resetCaptcha();
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
      onClose();
    };

    if (!isOnline) {
      setSubmitting(true);
      try {
        await saveOffline();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save bug report offline.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!turnstileToken) {
      setError('Please complete the security verification check.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await submitBugReport({
        summary: cleanSummary,
        description: cleanDesc,
        pageUrl: pageUrl.trim() || '/',
        reporterName: reporterName.trim(),
        reporterContact: reporterContact.trim(),
        deviceInfo,
        turnstileToken,
        clientRequestId,
      });
      setSummary('');
      setDescription('');
      setReporterName('');
      setReporterContact('');
      resetCaptcha();
      showToast(
        res.duplicate
          ? 'This bug report was already received earlier.'
          : 'Bug report submitted. Thank you for helping improve the site!',
        'success',
      );
      onClose();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through to show original error
        }
      }
      resetCaptcha();
      setError(err instanceof Error ? err.message : 'Could not submit bug report right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const captchaReady = isSupabaseConfigured() && isTurnstileConfigured();

  return (
    <Modal open={open} title="Report a Bug" onClose={onClose}>
      <form className="stack-sm" onSubmit={handleSubmit} noValidate>
        <p className="m-0 text-xs muted-text">
          Found something broken or looking wrong? Share the details below — our team will review it.
        </p>

        <div className="field-group">
          <label htmlFor="bug-summary" className="field-label">
            Summary <span aria-hidden="true">*</span>
          </label>
          <input
            id="bug-summary"
            type="text"
            className="input-field"
            placeholder="e.g., Venue map not loading on mobile"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-description" className="field-label">
            What went wrong? <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="bug-description"
            className="input-field"
            rows={4}
            placeholder="Describe the issue and steps to reproduce it..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1500}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-page" className="field-label">
            Page URL
          </label>
          <input
            id="bug-page"
            type="text"
            className="input-field"
            placeholder="/events"
            value={pageUrl}
            onChange={(e) => setPageUrl(e.target.value)}
            maxLength={300}
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-name" className="field-label">
            Your Name (optional)
          </label>
          <input
            id="bug-name"
            type="text"
            className="input-field"
            placeholder="Your name"
            value={reporterName}
            onChange={(e) => setReporterName(e.target.value)}
            maxLength={80}
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-contact" className="field-label">
            Email or Phone (optional)
          </label>
          <input
            id="bug-contact"
            type="text"
            className="input-field"
            placeholder="Email or phone number for follow-up"
            value={reporterContact}
            onChange={(e) => setReporterContact(e.target.value)}
            maxLength={120}
          />
        </div>

        {!isOnline ? (
          <p className="m-0 text-xs field-note-offline" role="status">
            You are offline — your bug report will be saved on this device and queued for security verification when online.
          </p>
        ) : captchaReady ? (
          <div className="field-group">
            <div ref={turnstileRef} />
          </div>
        ) : (
          <p className="m-0 text-xs muted-text">
            Security verification is not configured right now.
          </p>
        )}

        {error ? (
          <p className="field-error m-0" role="alert">
            {error}
          </p>
        ) : null}

        <div className="row-wrap">
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={submitting || (isOnline && !captchaReady)}
          >
            {submitting
              ? isOnline
                ? 'Submitting…'
                : 'Saving…'
              : isOnline
                ? 'Submit Bug Report'
                : 'Save Offline'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
