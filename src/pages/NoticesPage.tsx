import { useEffect } from 'react';
import { Check, Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDisplayDate } from '../utils/helpers';
import { PageTopBar } from '../components/ui';

export function NoticesPage() {
  const { s, notices, prefs, markAllNoticesRead, markNoticeRead, navigate, filters, setFilters } = useApp();
  const readSet = new Set(prefs.readNoticeIds);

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

  return (
    <div className="stack-md">
      <div className="row-between-wrap">
        <PageTopBar title={s.nav_notices} showBack={false} />
        {notices.length > 0 ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={markAllNoticesRead}
          >
            <Check size={15} aria-hidden="true" />
            {s.mark_all_read}
          </button>
        ) : null}
      </div>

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
        <div className="fest-card fest-card-muted empty-state">
          <div className="empty-state-icon">
            <Megaphone size={20} aria-hidden="true" />
          </div>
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
                    {n.type === 'alert' ? (
                      <span className="pill pill-alert">{s.alert_badge}</span>
                    ) : null}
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
  const { s, notices, markNoticeRead, navigate } = useApp();
  const notice = notices.find((n) => n.id === noticeId);

  useEffect(() => {
    if (notice) markNoticeRead(notice.id);
  }, [notice, markNoticeRead]);

  if (!notice) {
    return (
      <div className="stack-md">
        <PageTopBar title={s.nav_notices} backFallback="/notices" />
        <div className="fest-card fest-card-pad empty-state">{s.empty_results}</div>
      </div>
    );
  }

  return (
    <div className="stack-md">
      <PageTopBar title={s.nav_notices} backFallback="/notices" />
      <article
        className={
          notice.type === 'alert'
            ? 'fest-card fest-card-alert fest-card-pad stack-sm'
            : 'fest-card fest-card-pad stack-sm'
        }
      >
        <div className="row-between-wrap">
          <div className="row-center">
            {notice.pinned ? <span className="pill pill-primary">{s.pinned_badge}</span> : null}
            {notice.type === 'alert' ? <span className="pill pill-alert">{s.alert_badge}</span> : null}
          </div>
          <span className="text-xs muted-text">
            {formatDisplayDate(notice.createdAtMillis, s.just_now)}
          </span>
        </div>
        <h2 className="m-0 font-display text-xl">{notice.title}</h2>
        <p className="m-0 pre-wrap leading-relaxed prose-measure text-sm">{notice.body}</p>
        {notice.eventId ? (
          <div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate(`/events/${encodeURIComponent(notice.eventId!)}`)}
            >
              {s.view_linked_event}
            </button>
          </div>
        ) : null}
      </article>
    </div>
  );
}
