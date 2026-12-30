import { useEffect, useMemo, useState } from 'react';
import { Newspaper, Pencil } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { RoleGuard, formatEventDate } from '../utils/helpers';

const FESTIVAL_DAYS = [1, 2, 3, 4, 5] as const;
const SUMMARY_PREVIEW_WORDS = 6;

const SHORT_DATES: Record<number, string> = {
  1: '6 Jan',
  2: '7 Jan',
  3: '8 Jan',
  4: '9 Jan',
  5: '10 Jan',
};

function detectCurrentFestivalDay(): number | null {
  const now = new Date();
  // IST date string (YYYY-MM-DD)
  const ist = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const map: Record<string, number> = {
    '2027-01-06': 1,
    '2027-01-07': 2,
    '2027-01-08': 3,
    '2027-01-09': 4,
    '2027-01-10': 5,
  };
  return map[ist] ?? null;
}

function formatUpdatedLabel(iso: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

function getSummaryPreview(text: string): { preview: string; truncated: boolean } {
  const trimmed = text.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length <= SUMMARY_PREVIEW_WORDS) {
    return { preview: trimmed, truncated: false };
  }
  return {
    preview: `${words.slice(0, SUMMARY_PREVIEW_WORDS).join(' ')}…`,
    truncated: true,
  };
}

export function DailyBitesSection() {
  const { dailyBites, staff, openAdminPanel } = useApp();

  const bitesByDay = useMemo(() => {
    const map = new Map<number, (typeof dailyBites)[number]>();
    for (const bite of dailyBites) {
      if (bite.day >= 1 && bite.day <= 5) {
        map.set(bite.day, bite);
      }
    }
    return map;
  }, [dailyBites]);

  const initialDay = useMemo(() => {
    const todayDay = detectCurrentFestivalDay();
    if (todayDay && bitesByDay.has(todayDay)) return todayDay;
    const publishedDays = FESTIVAL_DAYS.filter((d) => bitesByDay.has(d));
    if (publishedDays.length > 0) return publishedDays[publishedDays.length - 1];
    return todayDay ?? 1;
  }, [bitesByDay]);

  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [userPickedDay, setUserPickedDay] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);

  useEffect(() => {
    if (!userPickedDay) {
      setSelectedDay(initialDay);
    }
  }, [initialDay, userPickedDay]);

  useEffect(() => {
    setSummaryExpanded(false);
  }, [selectedDay]);

  if (bitesByDay.size === 0) {
    return null;
  }

  const activeBite = bitesByDay.get(selectedDay) || null;
  const activeDateLabel = formatEventDate(selectedDay, 'en');
  const updatedLabel = activeBite ? formatUpdatedLabel(activeBite.updatedAt) : '';
  const summaryPreview = activeBite ? getSummaryPreview(activeBite.summary) : null;
  const canEdit = Boolean(staff && RoleGuard.canManageDailyBites(staff.role, staff.disabled));

  return (
    <section className="home-section daily-bites-section" aria-label="Daily Bites newsletter">
      <div className="daily-bites-card">
        <header className="daily-bites-header">
          <div className="daily-bites-title-wrap">
            <span className="daily-bites-kicker">
              <Newspaper size={14} aria-hidden="true" />
              <span>Daily Newsletter</span>
            </span>
            <h2 className="daily-bites-title">Daily Bites</h2>
          </div>

          <div className="daily-bites-header-right">
            <span className="daily-bites-date-meta">{activeDateLabel}</span>
            {canEdit ? (
              <button
                type="button"
                className="btn btn-outline btn-sm daily-bites-edit-btn"
                onClick={() => openAdminPanel({ tab: 'daily_bites' })}
              >
                <Pencil size={13} aria-hidden="true" />
                <span>Edit</span>
              </button>
            ) : null}
          </div>
        </header>

        <div className="daily-bites-tabs" role="tablist" aria-label="Festival day editions">
          {FESTIVAL_DAYS.map((day) => {
            const isActive = selectedDay === day;
            const hasEdition = bitesByDay.has(day);
            return (
              <button
                key={day}
                id={`daily-bites-tab-${day}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="daily-bites-panel"
                className={`daily-bites-tab${isActive ? ' is-active' : ''}${hasEdition ? ' has-edition' : ''}`}
                onClick={() => {
                  setUserPickedDay(true);
                  setSelectedDay(day);
                }}
              >
                <span className="daily-bites-tab-day">{`Day ${day}`}</span>
                <span className="daily-bites-tab-date">{SHORT_DATES[day]}</span>
                {hasEdition ? <span className="daily-bites-dot" aria-label="Published" /> : null}
              </button>
            );
          })}
        </div>

        <div
          id="daily-bites-panel"
          role="tabpanel"
          aria-labelledby={`daily-bites-tab-${selectedDay}`}
          className="daily-bites-body"
        >
          {activeBite ? (
            <article className="daily-bites-edition">
              <div className="daily-bites-edition-meta">
                {`${formatDay('en', activeBite.day)} Edition`}
              </div>
              <h3 className="daily-bites-headline">{activeBite.headline}</h3>
              {activeBite.highlights.length > 0 ? (
                <ul className="daily-bites-highlights">
                  {activeBite.highlights.map((item, idx) => (
                    <li key={`${activeBite.day}-hl-${idx}`}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {summaryPreview ? (
                <div className="daily-bites-summary-wrap">
                  <p id="daily-bites-summary-text" className="daily-bites-summary">
                    {summaryExpanded || !summaryPreview.truncated
                      ? activeBite.summary
                      : summaryPreview.preview}
                  </p>
                  {summaryPreview.truncated ? (
                    <button
                      type="button"
                      className="daily-bites-summary-toggle"
                      aria-expanded={summaryExpanded}
                      aria-controls="daily-bites-summary-text"
                      onClick={() => setSummaryExpanded((prev) => !prev)}
                    >
                      {summaryExpanded ? 'Show less' : 'Read more'}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {updatedLabel ? (
                <div className="daily-bites-footer">{`Updated ${updatedLabel} IST`}</div>
              ) : null}
            </article>
          ) : (
            <div className="daily-bites-empty">
              <p className="daily-bites-empty-title">
                {`No edition published for ${formatDay('en', selectedDay)} yet.`}
              </p>
              <p className="daily-bites-empty-sub">
                Check back soon for daily highlights, announcements, and key moments.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
