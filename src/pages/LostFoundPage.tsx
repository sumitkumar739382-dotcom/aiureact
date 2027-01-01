import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Upload } from 'lucide-react';
import { TURNSTILE_SITE_KEY } from '../config';
import { useApp } from '../context/AppContext';
import {
  fetchPublicLostItems,
  getLostFoundEndpoint,
  isTurnstileConfigured,
  submitLostFoundReport,
} from '../services/api';
import {
  OFFLINE_SAVED_NOTICE,
  enqueueOfflineItem,
  generateClientRequestId,
  isLikelyOfflineError,
} from '../services/offlineQueue';
import type { LostFoundItem } from '../types';
import { RoleGuard, formatIsoDate } from '../utils/helpers';
import { LightboxModal, Modal, PageBanner, ResilientImg, type LightboxItem } from '../components/ui';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove?: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileLoadPromise: Promise<TurnstileApi> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileLoadPromise) return turnstileLoadPromise;
  turnstileLoadPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      turnstileLoadPromise = null;
      reject(new Error('Turnstile load timed out'));
    }, 15_000);
    const finishOk = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else {
        turnstileLoadPromise = null;
        reject(new Error('Turnstile unavailable'));
      }
    };
    const finishErr = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      turnstileLoadPromise = null;
      reject(new Error('Turnstile failed to load'));
    };

    const existing = document.querySelector(
      'script[src*="challenges.cloudflare.com/turnstile"]',
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', finishOk, { once: true });
      existing.addEventListener('error', finishErr, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = finishOk;
    script.onerror = finishErr;
    document.head.appendChild(script);
  });
  return turnstileLoadPromise;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function LostFoundPage() {
  const { s, staff, isOnline, showToast } = useApp();
  const endpoint = getLostFoundEndpoint();
  const canViewStaffLf = Boolean(
    staff && RoleGuard.canViewLostFound(staff.role, staff.disabled),
  );

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);

  // Report modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [kind, setKind] = useState<'lost' | 'found'>('lost');
  const [itemTitle, setItemTitle] = useState('');
  const [place, setPlace] = useState('');
  const [itemDate, setItemDate] = useState('');
  const [desc, setDesc] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState('');
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  const loadLf = useCallback(() => {
    if (!endpoint) {
      setItems([]);
      setLoading(false);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    fetchPublicLostItems()
      .then((list) => {
        // Public list strictly shows open lost items only (no PII returned by Edge Function)
        setItems(
          list.filter((it) => it.kind !== 'found' && it.status !== 'hidden' && it.status !== 'returned'),
        );
        setLoading(false);
      })
      .catch(() => {
        setError(s.lf_load_error);
        setLoading(false);
      });
  }, [endpoint, s.lf_load_error]);

  useEffect(() => {
    if (endpoint) loadLf();
  }, [endpoint, loadLf]);

  // Mount Cloudflare Turnstile when modal opens
  useEffect(() => {
    if (!modalOpen) {
      widgetIdRef.current = null;
      setTurnstileToken('');
      setTurnstileStatus('');
      return;
    }
    if (!isTurnstileConfigured()) {
      setTurnstileStatus(s.lf_turnstile_unconfigured);
      return;
    }
    let cancelled = false;
    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled || !turnstileRef.current) return;
        turnstileRef.current.replaceChildren();
        widgetIdRef.current = turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (tok) => {
            setTurnstileToken(String(tok || ''));
            setFormError('');
          },
          'expired-callback': () => {
            setTurnstileToken('');
          },
          'error-callback': () => {
            setTurnstileToken('');
            setTurnstileStatus(s.lf_turnstile_error);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setTurnstileStatus(s.lf_turnstile_error);
      });
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore teardown errors
        }
      }
      widgetIdRef.current = null;
    };
  }, [modalOpen, s.lf_turnstile_unconfigured, s.lf_turnstile_error]);

  const openModal = (initialKind: 'lost' | 'found' = 'lost') => {
    setKind(initialKind);
    setItemTitle('');
    setPlace('');
    setItemDate('');
    setDesc('');
    setReporterName('');
    setReporterPhone('');
    setFile(null);
    setFormError('');
    setTurnstileToken('');
    setTurnstileStatus('');
    setModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    if (picked && (!picked.type || !ALLOWED_IMAGE_TYPES.includes(picked.type.toLowerCase()))) {
      setFormError(s.lf_select_image_error);
      setFile(null);
      e.target.value = '';
      return;
    }
    setFormError('');
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const isLost = kind === 'lost';

    if (isLost && (!itemTitle.trim() || itemTitle.trim().length > 120)) {
      setFormError(s.lf_item_required_error);
      return;
    }
    if (!place.trim() || place.trim().length > 160) {
      setFormError(s.lf_place_required_error);
      return;
    }
    if (isLost && !itemDate.trim()) {
      setFormError(s.lf_date_required_error);
      return;
    }
    if (!desc.trim() || desc.trim().length > 500) {
      setFormError(s.lf_desc_required_error);
      return;
    }
    if (isLost && (!reporterName.trim() || reporterName.trim().length > 80)) {
      setFormError(s.lf_name_required_error);
      return;
    }
    if (isLost && (reporterPhone.trim().length < 6 || reporterPhone.trim().length > 24)) {
      setFormError(s.lf_phone_required_error);
      return;
    }
    if (!isLost && !file) {
      setFormError(s.lf_photo_required_error);
      return;
    }
    if (file && !ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setFormError(s.lf_select_image_error);
      return;
    }
    const reportPayload = {
      kind,
      item: isLost ? itemTitle.trim() : '',
      place: place.trim(),
      itemDate: isLost ? itemDate.trim() : '',
      description: desc.trim(),
      reporterName: isLost ? reporterName.trim() : '',
      reporterPhone: isLost ? reporterPhone.trim() : '',
    };
    const clientRequestId = generateClientRequestId();

    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'lost_found',
        label: isLost ? `Lost: ${itemTitle.trim()}` : `Found at ${place.trim()}`,
        clientRequestId,
        payload: reportPayload,
        file,
      });
      setModalOpen(false);
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };

    if (!isOnline) {
      setSubmitting(true);
      try {
        await saveOffline();
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Could not save report offline.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!isTurnstileConfigured()) {
      setFormError(s.lf_turnstile_unconfigured);
      return;
    }
    if (!turnstileToken) {
      setFormError(s.lf_turnstile_required);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitLostFoundReport(reportPayload, file, turnstileToken, clientRequestId);
      setModalOpen(false);
      showToast(
        res.duplicate
          ? 'This report was already submitted earlier.'
          : isLost
            ? s.lost_found_submitted_lost
            : s.lost_found_submitted_found,
        'success',
      );
      if (isLost) loadLf();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through to show error
        }
      }
      setFormError(err instanceof Error ? err.message : s.lf_upload_failed);
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.reset) {
        window.turnstile.reset(widgetIdRef.current);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isLost = kind === 'lost';

  return (
    <div className="stack-md">
      <PageBanner
        title={s.lost_found_title}
        subtitle={s.lost_found_banner_sub}
        kicker={s.date_pill}
        image="/images/img_theatre_literary_arts.webp"
        tone="maroon"
      />
      <div className="row-wrap">
        <div className="row-wrap">
          {endpoint ? (
            <button
              type="button"
              className={loading ? 'btn btn-outline btn-sm btn-loading' : 'btn btn-outline btn-sm'}
              disabled={loading}
              aria-busy={loading}
              onClick={loadLf}
            >
              {!loading ? <RefreshCw size={15} aria-hidden="true" /> : null}
              {s.refresh_button}
            </button>
          ) : null}
          {endpoint ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openModal('lost')}>
              <Upload size={15} aria-hidden="true" />
              {s.lf_report_btn}
            </button>
          ) : null}
        </div>
      </div>

      {!endpoint ? (
        <div className="fest-card fest-card-muted empty-state stack-xs">
          <p className="m-0 font-semibold">{s.lost_found_unconfigured}</p>
          {canViewStaffLf ? (
            <p className="m-0 text-sm muted-text prose-measure">{s.lf_unconfigured_hint}</p>
          ) : null}
        </div>
      ) : error ? (
        <div className="inline-alert row-between-wrap" role="alert">
          <span className="text-sm flex-1">{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadLf}>
            {s.retry_button}
          </button>
        </div>
      ) : null}

      {endpoint && loading && items.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state text-sm muted-text" aria-live="polite">
          {s.loading_data}
        </div>
      ) : endpoint && !error && items.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.lost_found_empty}</p>
        </div>
      ) : items.length > 0 ? (
        <div className="gallery-grid">
          {items.map((it) => {
            const title = it.item || it.description || 'Lost item';
            const dateLabel = formatIsoDate(it.itemDate);
            const metaParts = [s.lf_status_lost];
            if (dateLabel) metaParts.push(dateLabel);
            const show = () =>
              setLightboxItem({
                badge: metaParts.join(' · '),
                imgSrc: it.photoUrl || '',
                title,
                caption: [
                  it.description,
                  it.place ? `${s.lf_place_prefix} ${it.place}` : '',
                  s.lf_public_contact_hint,
                ]
                  .filter(Boolean)
                  .join(' — '),
                actionLabel: s.lf_type_found,
                onAction: () => {
                  setLightboxItem(null);
                  openModal('found');
                },
              });
            return (
              <article
                key={it.id}
                className="fest-card fest-card-clickable gallery-card"
                role="button"
                tabIndex={0}
                onClick={show}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    show();
                  }
                }}
              >
                {it.photoUrl ? (
                  <div className="gallery-card-media">
                    <ResilientImg src={it.photoUrl} alt={title} width={800} height={600} />
                    <span className="pill pill-alert gallery-day-badge">{s.lf_status_lost}</span>
                  </div>
                ) : null}
                <div className="fest-card-pad stack-xs">
                  <div className="row-between-wrap">
                    {!it.photoUrl ? <span className="pill pill-alert">{s.lf_status_lost}</span> : <span />}
                    {dateLabel ? <span className="text-xs muted-text">{dateLabel}</span> : null}
                  </div>
                  <h2 className="m-0 font-display text-base">{title}</h2>
                  {it.description ? <p className="m-0 text-sm muted-text">{it.description}</p> : null}
                  {it.place ? (
                    <div className="text-xs muted-text">{`${s.lf_place_prefix} ${it.place}`}</div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      <Modal open={modalOpen} title={s.lf_form_title} onClose={() => setModalOpen(false)}>
        <form className="stack-sm" noValidate onSubmit={handleSubmit}>
          <div className="field-group">
            <div className="field-label">{s.lf_type_label}</div>
            <div className="chip-row" role="group" aria-label={s.lf_type_label}>
              <button
                type="button"
                className={isLost ? 'chip active' : 'chip'}
                aria-pressed={isLost}
                onClick={() => {
                  setKind('lost');
                  setFormError('');
                }}
              >
                {s.lf_type_lost}
              </button>
              <button
                type="button"
                className={!isLost ? 'chip active' : 'chip'}
                aria-pressed={!isLost}
                onClick={() => {
                  setKind('found');
                  setFormError('');
                }}
              >
                {s.lf_type_found}
              </button>
            </div>
          </div>

          <p className="text-sm muted-text m-0">
            {isLost ? s.lf_lost_privacy_note : s.lf_found_privacy_note}
          </p>

          {isLost ? (
            <div className="field-group">
              <label htmlFor="lf-item" className="field-label">
                {s.lf_item_label}
              </label>
              <input
                id="lf-item"
                type="text"
                className="input-field"
                maxLength={120}
                placeholder={s.lf_item_placeholder}
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                required
              />
            </div>
          ) : null}

          <div className="field-group">
            <label htmlFor="lf-place" className="field-label">
              {s.lf_place_label}
            </label>
            <input
              id="lf-place"
              type="text"
              className="input-field"
              maxLength={160}
              placeholder={s.lf_place_placeholder}
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              required
            />
          </div>

          {isLost ? (
            <div className="field-group">
              <label htmlFor="lf-date" className="field-label">
                {s.lf_date_label}
              </label>
              <input
                id="lf-date"
                type="date"
                className="input-field"
                value={itemDate}
                onChange={(e) => setItemDate(e.target.value)}
                required
              />
            </div>
          ) : null}

          <div className="field-group">
            <label htmlFor="lf-desc" className="field-label">
              {s.lf_desc_label}
            </label>
            <textarea
              id="lf-desc"
              className="input-field"
              rows={3}
              maxLength={500}
              placeholder={s.lf_desc_placeholder}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              required
            />
          </div>

          {isLost ? (
            <>
              <div className="field-group">
                <label htmlFor="lf-name" className="field-label">
                  {s.lf_name_label}
                </label>
                <input
                  id="lf-name"
                  type="text"
                  autoComplete="name"
                  className="input-field"
                  maxLength={80}
                  placeholder={s.lf_name_placeholder}
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="lf-phone" className="field-label">
                  {s.lf_phone_label}
                </label>
                <input
                  id="lf-phone"
                  type="tel"
                  autoComplete="tel"
                  className="input-field"
                  maxLength={24}
                  placeholder={s.lf_phone_placeholder}
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                  required
                />
              </div>
            </>
          ) : null}

          <div className="field-group">
            <label htmlFor="lf-file" className="field-label">
              {isLost ? s.lf_photo_optional_label : s.lf_photo_label}
            </label>
            <input
              id="lf-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="input-field"
              onChange={handleFileChange}
              required={!isLost}
            />
          </div>

          <div ref={turnstileRef} id="lf-turnstile-widget" className="turnstile-box" />
          {turnstileStatus ? (
            <p className="text-sm muted-text m-0">{turnstileStatus}</p>
          ) : null}

          {formError ? (
            <div className="field-error" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setModalOpen(false)}
            >
              {s.cancel_button}
            </button>
            <button
              type="submit"
              className={submitting ? 'btn btn-primary btn-loading' : 'btn btn-primary'}
              disabled={submitting || (isOnline && !isTurnstileConfigured())}
              aria-busy={submitting}
            >
              {submitting ? s.lf_uploading_btn : isOnline ? s.lf_submit_btn : 'Save Offline'}
            </button>
          </div>
        </form>
      </Modal>

      <LightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
}
