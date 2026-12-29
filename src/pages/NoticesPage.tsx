import { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getPushSubscriptionState,
  subscribeToNoticePush,
  unsubscribeFromNoticePush,
  type PushSubscriptionState,
} from '../services/pushNotifications';
import { RoleGuard, formatDisplayDate } from '../utils/helpers';
import { PageBanner, ShareButton } from '../components/ui';

function noticeTypeLabel(type: 'general' | 'event' | 'alert', s: ReturnType<typeof useApp>['s']): string {
  if (type === 'alert') return s.notice_type_alert;
  if (type === 'event') return s.notice_type_event;
  return s.notice_type_general;
}

export function NoticesPage() {
  const { s, notices, prefs, markAllNoticesRead, markNoticeRead, navigate, filters, setFilters, showToast, staff, openAdminPanel } =
    useApp();
  const [pushState, setPushState] = useState<PushSubscriptionState>('prompt');
  const [pushBusy, setPushBusy] = useState(false);

  // Read current state passively on mount — never request permission on page load
  useEffect(() => {
    let active = true;
    void getPushSubscriptionState().then((state) => {
      if (active) setPushState(state);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushState === 'enabled') {
        const res = await unsubscribeFromNoticePush();
        if (res.ok) {
          setPushState('prompt');
          showToast('Notice notifications turned off.', 'info');
        } else {
          showToast(res.reason, 'error');
        }
      } else {
        const res = await subscribeToNoticePush();
        if (res.ok) {
          setPushState('enabled');
          showToast('Notifications enabled for new notices.', 'success');
        } else {
          const next = await getPushSubscriptionState();
          setPushState(next);
          showToast(res.reason, 'error');
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const readSet = new Set(prefs.readNoticeIds);
  const unreadCount = notices.filter((n) => !readSet.has(n.id)).length;

  const sorted = [...notices].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (b.createdAtMillis || 0) - (a.createdAtMillis || 0);
  });

  const filtered =
    filters.noticeFilter === 'all'
      ? sorted
      : sorted.filter((n) => n.type === filters.noticeFilter);

  const filterKeys: Array<'all' | 'general' | 'event' | 'alert'> = [
    'all',
    'general',
    'event',
    'alert',
  ];

  const pushButtonLabel =
    pushState === 'enabled'
      ? 'Notifications enabled'
      : 'Enable notifications';

  return (
    <div className="stack-md">
      <PageBanner
        title={s.nav_notices}
        subtitle={s.notices_banner_sub}
        kicker={notices.length > 0 ? `${notices.length} · ${s.date_pill}` : s.date_pill}
        image="/images/venues/venue_swatantrata_bhawan.jpg"
        tone="plum"
        actions={
          <>
            <button
              type="button"
              className="btn btn-sm page-banner-btn"
              onClick={handleTogglePush}
              disabled={pushBusy}
              aria-pressed={pushState === 'enabled'}
            >
              {pushState === 'enabled' ? (
                <BellOff size={15} aria-hidden="true" />
              ) : (
                <Bell size={15} aria-hidden="true" />
              )}
              {pushButtonLabel}
            </button>
            {unreadCount > 0 ? (
              <button
                type="button"
                className="btn btn-sm page-banner-btn"
                onClick={markAllNoticesRead}
              >
                <Check size={15} aria-hidden="true" />
                {s.mark_all_read}
              </button>
            ) : null}
            {staff && RoleGuard.canPostNotices(staff.role, staff.disabled) ? (
              <button
                type="button"
                className="btn btn-sm page-banner-btn"
                onClick={() => openAdminPanel({ tab: 'notices' })}
              >
                Manage Notices
              </button>
            ) : null}
          </>
        }
      />

      <div className="chip-row" role="group" aria-label={s.nav_notices}>
        {filterKeys.map((f) => {
          const active = filters.noticeFilter === f;
          const label = s[`filter_${f}`] || f;
          return (
            <button
              key={f}
              type="button"
              className={active ? 'chip active' : 'chip'}
              aria-pressed={active}
              onClick={() => setFilters((prev) => ({ ...prev, noticeFilter: f }))}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state-flat stack-xs">
          <Megaphone size={22} aria-hidden="true" />
          <p className="muted-text m-0">{s.notices_publish_soon}</p>
        </div>
      ) : (
        <div className="stack-sm">
          {filtered.map((n) => {
            const unread = !readSet.has(n.id);
            const cls = [
              'fest-card',
              'fest-card-clickable',
              'fest-card-pad',
              'stack-xs',
              n.type === 'alert' ? 'fest-card-alert' : '',
              unread ? 'fest-card-unread' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const open = () => {
              markNoticeRead(n.id);
              navigate(`/notices/${encodeURIComponent(n.id)}`);
            };
            return (
              <article
                key={n.id}
                className={cls}
                role="button"
                tabIndex={0}
                onClick={open}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open();
                  }
                }}
              >
                <div className="row-between-wrap">
                  <div className="row-center">
                    {unread ? <span className="unread-dot" aria-label="Unread" /> : null}
                    {n.pinned ? <span className="pill pill-primary">{s.pinned_badge}</span> : null}
                    <span className={n.type === 'alert' ? 'pill pill-alert' : 'pill pill-secondary'}>
                      {noticeTypeLabel(n.type, s)}
                    </span>
                  </div>
                  <span className="text-xs muted-text">
                    {formatDisplayDate(n.createdAtMillis, s.just_now)}
                  </span>
                </div>
                <h2 className="m-0 font-display text-lg">{n.title}</h2>
                <p className="m-0 text-sm muted-text prose-measure">
                  {n.body.length > 180 ? `${n.body.slice(0, 180)}…` : n.body}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function NoticeDetailPage({ noticeId }: { noticeId: string }) {
  const { s, notices, markNoticeRead, navigate, staff, openAdminPanel } = useApp();
  const notice = notices.find((n) => n.id === noticeId);

  useEffect(() => {
    if (notice) markNoticeRead(notice.id);
  }, [notice, markNoticeRead]);

  if (!notice) {
    return (
      <div className="stack-md">
        <PageBanner
          title={s.nav_notices}
          subtitle={s.notices_banner_sub}
          image="/images/venues/venue_swatantrata_bhawan.jpg"
          tone="plum"
          showBack
          backFallback="/notices"
        />
        <div className="fest-card fest-card-pad empty-state">{s.empty_results}</div>
      </div>
    );
  }

  return (
    <div className="stack-md">
      <PageBanner
        title={notice.title}
        subtitle={formatDisplayDate(notice.createdAtMillis, s.just_now)}
        kicker={[notice.pinned ? s.pinned_badge : '', noticeTypeLabel(notice.type, s)]
          .filter(Boolean)
          .join(' · ')}
        image="/images/venues/venue_swatantrata_bhawan.jpg"
        tone={notice.type === 'alert' ? 'maroon' : notice.type === 'event' ? 'teal' : 'plum'}
        showBack
        backFallback="/notices"
      />
      <article
        className={
          notice.type === 'alert'
            ? 'fest-card fest-card-alert fest-card-pad stack-sm'
            : 'fest-card fest-card-pad stack-sm'
        }
      >
        <p className="m-0 pre-wrap leading-relaxed prose-measure text-sm">{notice.body}</p>
        <div className="row-wrap">
          {notice.eventId ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate(`/events/${encodeURIComponent(notice.eventId!)}`)}
            >
              {s.view_linked_event}
            </button>
          ) : null}
          <ShareButton
            title={notice.title}
            text={`${notice.title} — Kashi Yuva Mahotsav 2027 Notice`}
            path={`/notices/${encodeURIComponent(notice.id)}`}
          />
          {staff && RoleGuard.canPostNotices(staff.role, staff.disabled) ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => openAdminPanel({ tab: 'notices', editId: notice.id })}
            >
              Edit Notice
            </button>
          ) : null}
        </div>
      </article>
    </div>
  );
}
