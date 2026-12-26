import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw, Shield, Trash2 } from 'lucide-react';
import {
  INTERNAL_EMAIL_DOMAIN,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  getLockoutState,
  isSupabaseConfigured,
  recordFailedLogin,
  resetLoginLockout,
  useApp,
} from '../context/AppContext';
import type { StaffProfile, StaffRole } from '../types';
import { RoleGuard, formatDisplayDate } from '../utils/helpers';
import { PageTopBar, SectionHeader } from '../components/ui';

const TAB_LABELS: Record<string, string> = {
  notices: 'Notices',
  events: 'Events',
  venues: 'Venues',
  gallery: 'Gallery',
  lost_found: 'Lost & Found',
  contacts: 'Contacts',
  staff: 'Staff',
  audit: 'Audit',
};

export function AdminPage() {
  const {
    staff,
    accessToken,
    setStaffSession,
    notices,
    venues,
    events,
    emergencyContacts,
    refreshRemoteData,
    showToast,
    s,
  } = useApp();

  const configured = isSupabaseConfigured();

  // Sign-in state
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [lockout, setLockout] = useState(() => getLockoutState());

  // Console state
  const allowedTabs = staff ? RoleGuard.allowedAdminTabs(staff.role, staff.disabled) : [];
  const [activeTab, setActiveTab] = useState<string>(allowedTabs[0] || 'notices');

  // Notice composer
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nType, setNType] = useState<'general' | 'event' | 'alert'>('general');
  const [nPinned, setNPinned] = useState(false);
  const [postingNotice, setPostingNotice] = useState(false);

  // Remote desk data
  const [lostFoundRows, setLostFoundRows] = useState<Record<string, unknown>[]>([]);
  const [auditRows, setAuditRows] = useState<Record<string, unknown>[]>([]);
  const [loadingTab, setLoadingTab] = useState(false);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  const authHeaders = useCallback(
    () => ({
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    }),
    [accessToken],
  );

  const loadDeskRows = useCallback(
    async (tab: string) => {
      if (!configured || !accessToken) return;
      if (tab !== 'lost_found' && tab !== 'audit') return;
      setLoadingTab(true);
      try {
        const endpoint =
          tab === 'lost_found'
            ? `${SUPABASE_URL}/rest/v1/lost_found?select=*&order=created_at.desc&limit=50`
            : `${SUPABASE_URL}/rest/v1/audit_logs?select=*&order=created_at.desc&limit=50`;
        const res = await fetch(endpoint, { headers: authHeaders() });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            if (tab === 'lost_found') setLostFoundRows(data);
            else setAuditRows(data);
          }
        }
      } catch {
        // leave empty cleanly
      } finally {
        setLoadingTab(false);
      }
    },
    [accessToken, authHeaders, configured],
  );

  useEffect(() => {
    if (staff && accessToken) {
      void loadDeskRows(activeTab);
    }
  }, [activeTab, staff, accessToken, loadDeskRows]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const currentLock = getLockoutState();
    setLockout(currentLock);
    if (currentLock.lockedUntil > Date.now()) {
      const mins = Math.ceil((currentLock.lockedUntil - Date.now()) / 60000);
      setLoginError(`Too many failed attempts. Try again in ${mins} min.`);
      return;
    }

    if (!configured) {
      setLoginError('Staff authentication requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      return;
    }

    const cleanId = userId.trim();
    if (!cleanId || !password) {
      setLoginError('Enter both Staff User ID and Password.');
      return;
    }

    setSigningIn(true);
    try {
      const email = cleanId.includes('@') ? cleanId : `${cleanId}@${INTERNAL_EMAIL_DOMAIN}`;
      const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      if (!authRes.ok) {
        const nextLock = recordFailedLogin();
        setLockout(nextLock);
        throw new Error('Invalid staff credentials.');
      }

      const authData = await authRes.json();
      const token = String(authData?.access_token || '');
      const uid = String(authData?.user?.id || '');
      if (!token || !uid) throw new Error('Authentication failed.');

      const profileRes = await fetch(
        `${SUPABASE_URL}/rest/v1/staff?select=*&id=eq.${encodeURIComponent(uid)}&limit=1`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
          },
        },
      );
      if (!profileRes.ok) throw new Error('Could not verify staff role.');
      const rows = await profileRes.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || row.disabled) {
        throw new Error('This staff account is inactive or lacks access.');
      }

      const profile: StaffProfile = {
        id: uid,
        userId: String(row.user_id || cleanId),
        displayName: String(row.display_name || cleanId),
        role: String(row.role || 'volunteer') as StaffRole,
        venueId: row.venue_id ? String(row.venue_id) : null,
        disabled: Boolean(row.disabled),
        mustChangePassword: Boolean(row.must_change_password),
      };

      resetLoginLockout();
      setLockout({ attempts: 0, lockedUntil: 0 });
      setStaffSession(profile, token);
      setPassword('');
      showToast(`Signed in as ${profile.displayName}`, 'success');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nTitle.trim() || !nBody.trim() || !staff || !accessToken) return;
    setPostingNotice(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/notices`, {
        method: 'POST',
        headers: { ...authHeaders(), Prefer: 'return=representation' },
        body: JSON.stringify({
          title: nTitle.trim(),
          body: nBody.trim(),
          type: nType,
          pinned: nPinned,
          created_by: staff.displayName,
        }),
      });
      if (!res.ok) throw new Error('Could not post notice.');
      setNTitle('');
      setNBody('');
      setNType('general');
      setNPinned(false);
      await refreshRemoteData();
      showToast('Notice published.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post notice.', 'error');
    } finally {
      setPostingNotice(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    if (!accessToken) return;
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/notices?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not delete notice.');
      await refreshRemoteData();
      showToast('Notice deleted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleToggleVenueStatus = async (venueId: string, liveStatus: string) => {
    if (!accessToken) return;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/venues?id=eq.${encodeURIComponent(venueId)}`,
        {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify({ live_status: liveStatus }),
        },
      );
      if (!res.ok) throw new Error('Could not update venue status.');
      await refreshRemoteData();
      showToast('Venue status updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  if (!staff) {
    const locked = lockout.lockedUntil > Date.now();
    return (
      <div className="flex flex-col gap-6 max-w-md mx-auto py-4">
        <PageTopBar title={s.staff_login_title} />
        <p className="m-0 text-sm text-bhu-ink-muted leading-relaxed">{s.staff_login_desc}</p>

        {!configured && (
          <div className="bg-status-warning-bg border border-status-warning/40 rounded p-4 text-sm text-status-warning">
            Backend authentication is not configured. Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> in your environment to enable staff sign-in.
          </div>
        )}

        <form
          onSubmit={handleLogin}
          className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 sm:p-6 flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
            <span>{s.staff_userid_label}</span>
            <input
              type="text"
              autoComplete="username"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              disabled={locked || !configured}
              className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon disabled:opacity-60"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-semibold text-bhu-ink">
            <span>{s.staff_password_label}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={locked || !configured}
              className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon disabled:opacity-60"
            />
          </label>

          {loginError && (
            <p role="alert" className="m-0 text-sm font-semibold text-status-error">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={signingIn || locked || !configured}
            className="min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? s.loading_data : s.staff_login_button}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-bhu-maroon shrink-0" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-bhu-maroon m-0">
              {s.staff_login_title}
            </h1>
            <p className="m-0 text-xs sm:text-sm text-bhu-ink-muted">
              {staff.displayName} · {staff.role.replace('_', ' ')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setStaffSession(null, null);
            showToast('Signed out.', 'info');
          }}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded bg-bhu-ivory border border-bhu-sand-border hover:border-bhu-maroon text-sm font-bold text-bhu-maroon cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{s.logout_button}</span>
        </button>
      </div>

      {/* Role-gated tabs */}
      <div role="tablist" className="flex flex-wrap items-center gap-2">
        {allowedTabs.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-bhu-maroon text-white border-bhu-maroon'
                  : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
              }`}
            >
              {TAB_LABELS[tab] || tab}
            </button>
          );
        })}
      </div>

      {activeTab === 'notices' && RoleGuard.canPostNotices(staff.role, staff.disabled) && (
        <div className="flex flex-col gap-5">
          <form
            onSubmit={handlePostNotice}
            className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3"
          >
            <SectionHeader title="Post Notice" />
            <input
              type="text"
              required
              placeholder="Notice title"
              value={nTitle}
              onChange={(e) => setNTitle(e.target.value)}
              className="min-h-[44px] px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon"
            />
            <textarea
              required
              rows={3}
              placeholder="Notice details"
              value={nBody}
              onChange={(e) => setNBody(e.target.value)}
              className="px-3 py-2 bg-white border border-bhu-sand-border rounded text-sm focus:outline-none focus:border-bhu-maroon"
            />
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={nType}
                onChange={(e) => setNType(e.target.value as 'general' | 'event' | 'alert')}
                className="min-h-[44px] px-3 bg-white border border-bhu-sand-border rounded text-sm font-semibold"
              >
                <option value="general">General</option>
                <option value="event">Event</option>
                <option value="alert">Alert</option>
              </select>
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-bhu-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={nPinned}
                  onChange={(e) => setNPinned(e.target.checked)}
                />
                <span>Pin notice</span>
              </label>
              <button
                type="submit"
                disabled={postingNotice}
                className="ml-auto min-h-[44px] px-5 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark disabled:opacity-60 cursor-pointer"
              >
                {postingNotice ? 'Posting…' : 'Publish'}
              </button>
            </div>
          </form>

          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {notices.map((n) => (
              <div key={n.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-bhu-ink truncate">{n.title}</div>
                  <div className="text-xs text-bhu-ink-muted tabular-nums">
                    {n.type} · {formatDisplayDate(n.createdAtMillis, s.just_now)}
                  </div>
                </div>
                {RoleGuard.canManageNotices(staff.role, staff.disabled) && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteNotice(n.id)}
                    aria-label={s.delete_button}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded text-status-error hover:bg-status-error-bg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'venues' && RoleGuard.canManageAll(staff.role, staff.disabled) && (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {venues.map((v) => (
            <div key={v.id} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm text-bhu-ink">{v.name}</div>
                <div className="text-xs text-bhu-ink-muted">{v.liveStatus || 'No status set'}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {['Open', 'In Progress', 'Crowded', 'Closed'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleToggleVenueStatus(v.id, st)}
                    className={`min-h-[36px] px-3 rounded text-xs font-bold border cursor-pointer ${
                      v.liveStatus === st
                        ? 'bg-bhu-maroon text-white border-bhu-maroon'
                        : 'bg-white text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'lost_found' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <SectionHeader title="Lost & Found Reports" />
            <button
              type="button"
              onClick={() => void loadDeskRows('lost_found')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded bg-bhu-ivory border border-bhu-sand-border text-sm font-bold text-bhu-maroon cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingTab ? 'animate-spin' : ''}`} />
              <span>{s.refresh_button}</span>
            </button>
          </div>
          {lostFoundRows.length === 0 ? (
            <p className="m-0 text-sm text-bhu-ink-muted">No reports loaded.</p>
          ) : (
            <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
              {lostFoundRows.map((r, idx) => (
                <div key={String(r.id || idx)} className="px-4 py-3 text-sm flex flex-col gap-0.5">
                  <div className="font-bold text-bhu-ink">
                    {String(r.item || '')} · {String(r.kind || '').toUpperCase()}
                  </div>
                  <div className="text-xs text-bhu-ink-muted">
                    {String(r.place || '')} · {String(r.reporter_name || '')} ·{' '}
                    {String(r.reporter_phone || '')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="flex flex-col gap-3">
          <SectionHeader title="Audit Log" />
          {auditRows.length === 0 ? (
            <p className="m-0 text-sm text-bhu-ink-muted">No audit entries loaded.</p>
          ) : (
            <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
              {auditRows.map((r, idx) => (
                <div key={String(r.id || idx)} className="px-4 py-3 text-xs sm:text-sm">
                  <strong className="text-bhu-maroon">{String(r.action || 'Event')}</strong>{' '}
                  <span className="text-bhu-ink">{String(r.actor || '')}</span>{' '}
                  <span className="text-bhu-ink-muted tabular-nums">
                    · {formatDisplayDate(String(r.created_at || ''), '')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(activeTab === 'events' || activeTab === 'contacts' || activeTab === 'gallery' || activeTab === 'staff') && (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 text-sm text-bhu-ink-muted">
          {activeTab === 'events' && `${events.length} festival events synced.`}
          {activeTab === 'contacts' && `${emergencyContacts.length} helpline contacts active.`}
          {activeTab === 'gallery' && 'Use the Supabase gallery_images table to publish new day-wise festival photos.'}
          {activeTab === 'staff' && 'Manage staff roles and accounts directly in your Supabase staff table.'}
        </div>
      )}
    </div>
  );
}
