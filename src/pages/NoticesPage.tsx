import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCheck, ChevronRight, Pin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDisplayDate } from '../utils/helpers';
import { Breadcrumb, PageTopBar } from '../components/ui';

type NoticeFilter = 'all' | 'general' | 'event' | 'alert';

export function NoticesPage() {
  const { notices, prefs, navigate, s, markAllNoticesRead, unreadCount } = useApp();
  const [filter, setFilter] = useState<NoticeFilter>('all');

  const readSet = useMemo(() => new Set(prefs.readNoticeIds), [prefs.readNoticeIds]);

  const sorted = useMemo(() => {
    return [...notices]
      .filter((n) => (filter === 'all' ? true : n.type === filter))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAtMillis - a.createdAtMillis;
      });
  }, [notices, filter]);

  const filters: { id: NoticeFilter; label: string }[] = [
    { id: 'all', label: s.filter_all },
    { id: 'general', label: s.filter_general },
    { id: 'event', label: s.filter_event },
    { id: 'alert', label: s.filter_alert },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTopBar title={s.nav_notices} />
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNoticesRead}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded bg-bhu-ivory border border-bhu-sand-border hover:border-bhu-gold text-sm font-bold text-bhu-maroon transition-colors cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>{s.mark_all_read}</span>
          </button>
        )}
      </div>

      {/* Filter bar */}
      <div role="group" aria-label={s.nav_notices} className="flex flex-wrap items-center gap-2">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-bhu-maroon text-white border-bhu-maroon'
                  : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {sorted.length === 0 ? (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.empty_results}</p>
        </div>
      ) : (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {sorted.map((n) => {
            const unread = !readSet.has(n.id);
            const isAlert = n.type === 'alert';
            const metaParts: string[] = [];
            if (n.pinned) metaParts.push(s.pinned_badge);
            if (isAlert) metaParts.push(s.alert_badge);
            else if (n.type === 'event') metaParts.push(s.filter_event);
            else metaParts.push(s.filter_general);
            metaParts.push(formatDisplayDate(n.createdAtMillis, s.just_now));

            return (
              <a
                key={n.id}
                href={`/notices/${encodeURIComponent(n.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/notices/${encodeURIComponent(n.id)}`);
                }}
                className={`flex items-start justify-between gap-3 px-4 sm:px-5 py-4 transition-colors ${
                  isAlert ? 'bg-status-warning-bg/55 hover:bg-status-warning-bg' : 'hover:bg-bhu-sand/35'
                }`}
              >
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    {unread && (
                      <span
                        aria-label="Unread"
                        className="w-2 h-2 rounded-full bg-bhu-maroon shrink-0"
                      />
                    )}
                    {n.pinned && <Pin className="w-3.5 h-3.5 text-bhu-maroon shrink-0" />}
                    <h2
                      className={`font-display text-lg m-0 leading-snug ${
                        unread ? 'font-bold text-bhu-ink' : 'font-semibold text-bhu-ink/90'
                      }`}
                    >
                      {n.title}
                    </h2>
                  </div>
                  <p className="m-0 text-sm text-bhu-ink-muted line-clamp-2 leading-relaxed">
                    {n.body}
                  </p>
                  <p className="m-0 text-xs text-bhu-ink-muted tabular-nums font-medium">
                    {metaParts.join(' · ')}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-bhu-ink-muted shrink-0 mt-1" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function NoticeDetailPage({ noticeId }: { noticeId: string }) {
  const { notices, events, markNoticeRead, navigate, s } = useApp();
  const notice = useMemo(() => notices.find((n) => n.id === noticeId) || null, [notices, noticeId]);

  useEffect(() => {
    if (notice) markNoticeRead(notice.id);
  }, [notice, markNoticeRead]);

  if (!notice) {
    return (
      <div className="flex flex-col gap-5">
        <Breadcrumb items={[{ label: s.nav_home, href: '/' }, { label: s.nav_notices, href: '/notices' }]} />
        <PageTopBar title={s.nav_notices} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.empty_results}</p>
        </div>
      </div>
    );
  }

  const linkedEvent = notice.eventId ? events.find((e) => e.id === notice.eventId) || null : null;
  const metaParts: string[] = [];
  if (notice.pinned) metaParts.push(s.pinned_badge);
  if (notice.type === 'alert') metaParts.push(s.alert_badge);
  else if (notice.type === 'event') metaParts.push(s.filter_event);
  else metaParts.push(s.filter_general);
  metaParts.push(formatDisplayDate(notice.createdAtMillis, s.just_now));

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_notices, href: '/notices' },
          { label: notice.title },
        ]}
      />

      <div className="flex flex-col gap-2">
        <PageTopBar title={notice.title} />
        <p className="m-0 pl-12 text-xs sm:text-sm font-semibold text-bhu-maroon tabular-nums">
          {metaParts.join(' · ')}
        </p>
      </div>

      <article
        className={`rounded border p-5 sm:p-6 text-base text-bhu-ink leading-relaxed whitespace-pre-line ${
          notice.type === 'alert'
            ? 'bg-status-warning-bg/70 border-status-warning/40'
            : 'bg-bhu-ivory border-bhu-sand-border'
        }`}
      >
        {notice.body}
      </article>

      {linkedEvent && (
        <div>
          <button
            type="button"
            onClick={() => navigate(`/events/${encodeURIComponent(linkedEvent.id)}`)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark transition-colors cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            <span>
              {s.view_linked_event}: {linkedEvent.title}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
