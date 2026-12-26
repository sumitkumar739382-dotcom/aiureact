import React, { useCallback, useEffect, useState } from 'react';
import { Package, Plus, RefreshCw, Shield } from 'lucide-react';
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  getLostFoundEndpoint,
  isSupabaseConfigured,
  useApp,
} from '../context/AppContext';
import type { LostFoundItem } from '../types';
import { RoleGuard, formatIsoDate } from '../utils/helpers';
import { Modal, PageTopBar } from '../components/ui';

export function LostFoundPage() {
  const { s, staff, navigate, showToast } = useApp();
  const configured = isSupabaseConfigured();
  const canModerate = Boolean(staff && RoleGuard.canViewLostFound(staff.role, staff.disabled));

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Report form state
  const [kind, setKind] = useState<'lost' | 'found'>('lost');
  const [itemName, setItemName] = useState('');
  const [place, setPlace] = useState('');
  const [itemDate, setItemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadPublicLost = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/lost_found_public?select=id,kind,item,description,place,item_date,photo_url,status,created_at&kind=eq.lost&status=eq.open&order=created_at.desc`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        },
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) {
          setItems(
            rows.map((r: Record<string, unknown>) => ({
              id: String(r.id || ''),
              kind: 'lost',
              item: String(r.item || ''),
              description: String(r.description || ''),
              place: String(r.place || ''),
              itemDate: String(r.item_date || ''),
              photoUrl: String(r.photo_url || ''),
              status: 'open',
              createdAt: String(r.created_at || ''),
            })),
          );
        }
      }
    } catch {
      // ignore fetch errors cleanly
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void loadPublicLost();
  }, [loadPublicLost]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!itemName.trim() || !place.trim() || !description.trim() || !reporterName.trim() || !reporterPhone.trim()) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (description.trim().length > 500) {
      setFormError('Description must be 500 characters or fewer.');
      return;
    }
    if (!configured) {
      setFormError(s.lost_found_unconfigured);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = getLostFoundEndpoint();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          kind,
          item: itemName.trim(),
          place: place.trim(),
          item_date: itemDate,
          description: description.trim(),
          reporter_name: reporterName.trim(),
          reporter_phone: reporterPhone.trim(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(String(body?.error || 'Could not submit report. Please try again.'));
      }
      showToast(
        kind === 'lost' ? s.lost_found_submitted_lost : s.lost_found_submitted_found,
        'success',
      );
      setItemName('');
      setPlace('');
      setDescription('');
      setReporterName('');
      setReporterPhone('');
      setReportOpen(false);
      if (kind === 'lost') void loadPublicLost();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : s.lost_found_unconfigured);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTopBar title={s.lost_found_title} />
        <div className="flex flex-wrap items-center gap-2">
          {canModerate && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded bg-bhu-ivory border border-bhu-indigo/40 text-bhu-indigo text-sm font-bold hover:bg-bhu-indigo/5 cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>{s.lf_moderate_btn}</span>
            </button>
          )}
          {configured && (
            <>
              <button
                type="button"
                onClick={() => void loadPublicLost()}
                aria-label={s.refresh_button}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded bg-bhu-ivory border border-bhu-sand-border hover:border-bhu-gold text-bhu-ink cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{s.lf_report_btn}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!configured ? (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-6 flex flex-col gap-2">
          <p className="m-0 font-bold text-bhu-ink">{s.lost_found_unconfigured}</p>
          <p className="m-0 text-sm text-bhu-ink-muted">{s.lf_unconfigured_hint}</p>
          <p className="m-0 text-sm text-bhu-ink-muted">{s.lf_public_contact_hint}</p>
        </div>
      ) : (
        <>
          <p className="m-0 text-sm text-bhu-ink-muted leading-relaxed">
            {s.lf_public_contact_hint}
          </p>

          {loading && items.length === 0 ? (
            <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center text-bhu-ink-muted">
              {s.loading_data}
            </div>
          ) : items.length === 0 ? (
            <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center flex flex-col items-center gap-2">
              <Package className="w-7 h-7 text-bhu-ink-muted" />
              <p className="m-0 text-bhu-ink-muted">{s.lost_found_empty}</p>
            </div>
          ) : (
            <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
              {items.map((it) => (
                <article key={it.id} className="p-4 sm:p-5 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-bhu-ink m-0">
                      {it.item}
                    </h2>
                    <span className="text-xs font-bold text-bhu-maroon tabular-nums">
                      {s.lf_status_lost} · {formatIsoDate(it.itemDate)}
                    </span>
                  </div>
                  <p className="m-0 text-sm text-bhu-ink leading-relaxed">{it.description}</p>
                  <p className="m-0 text-xs text-bhu-ink-muted">
                    {s.lf_place_prefix} <span className="font-semibold text-bhu-ink">{it.place}</span>
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title={s.lf_form_title}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-bhu-maroon">{s.lf_type_label}</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={kind === 'lost'}
                onClick={() => setKind('lost')}
                className={`min-h-[44px] px-3 rounded text-sm font-bold border transition-colors cursor-pointer ${
                  kind === 'lost'
                    ? 'bg-bhu-maroon text-white border-bhu-maroon'
                    : 'bg-white text-bhu-ink border-bhu-sand-border'
                }`}
              >
                {s.lf_type_lost}
              </button>
              <button
                type="button"
                aria-pressed={kind === 'found'}
                onClick={() => setKind('found')}
                className={`min-h-[44px] px-3 rounded text-sm font-bold border transition-colors cursor-pointer ${
                  kind === 'found'
                    ? 'bg-bhu-indigo text-white border-bhu-indigo'
                    : 'bg-white text-bhu-ink border-bhu-sand-border'
                }`}
              >
                {s.lf_type_found}
              </button>
            </div>
            <p className="m-0 text-xs text-bhu-ink-muted">
              {kind === 'lost' ? s.lf_lost_privacy_note : s.lf_found_privacy_note}
            </p>
          </div>

          <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
            <span>{s.lf_item_label}</span>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={s.lf_item_placeholder}
              className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
              <span>{s.lf_place_label}</span>
              <input
                type="text"
                required
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder={s.lf_place_placeholder}
                className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
              <span>{s.lf_date_label}</span>
              <input
                type="date"
                required
                value={itemDate}
                onChange={(e) => setItemDate(e.target.value)}
                className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm tabular-nums focus:outline-none focus:border-bhu-maroon"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
            <span>{s.lf_desc_label}</span>
            <textarea
              required
              maxLength={500}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={s.lf_desc_placeholder}
              className="px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon resize-y"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
              <span>{s.lf_name_label}</span>
              <input
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder={s.lf_name_placeholder}
                className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
              <span>{s.lf_phone_label}</span>
              <input
                type="tel"
                required
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder={s.lf_phone_placeholder}
                className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm tabular-nums focus:outline-none focus:border-bhu-maroon"
              />
            </label>
          </div>

          {formError && (
            <p role="alert" className="m-0 text-sm font-semibold text-status-error">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded border border-bhu-sand-border bg-white text-sm font-bold text-bhu-ink cursor-pointer"
            >
              {s.cancel_button}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark disabled:opacity-60 cursor-pointer"
            >
              {submitting ? s.lf_uploading_btn : s.lf_submit_btn}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
