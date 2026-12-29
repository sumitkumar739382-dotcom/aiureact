import { useMemo } from 'react';
import { Calendar, Clock, MapPin, Settings, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCategory, formatDay, formatDuration } from '../i18n/strings';
import {
  categorySlug,
  formatBrochureTiming,
  formatEventDate,
  isCompetitionEvent,
  sortEvents,
} from '../utils/helpers';
import { CategoryIcon, PageBanner, SectionHeader } from '../components/ui';

export function SchedulePage() {
  const { s, events, venues, prefs, toggleSavedEvent, navigate } = useApp();
  const isHi = prefs.lang === 'hi';
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const savedSet = new Set(prefs.savedEventIds);

  const dayGroups = useMemo(() => {
    const savedEvents = events.filter((ev) => savedSet.has(ev.id));
    const expanded = sortEvents(
      savedEvents.flatMap((ev) => {
        const slots = [
          {
            day: ev.day,
            startTime: ev.startTime,
            venueId: ev.venueId,
            label: ev.additionalSlots?.length ? 'First 9 plays' : '',
          },
          ...(ev.additionalSlots || []).map((slot) => ({
            day: slot.day,
            startTime: slot.startTime || ev.startTime,
            venueId: slot.venueId || ev.venueId,
            label: slot.label || '',
          })),
        ];
        return slots.map((slot) => ({
          ...ev,
          slotKey: `${ev.id}-${slot.day}-${slot.startTime}`,
          slotLabel: slot.label || '',
          day: slot.day,
          startTime: slot.startTime,
          venueId: slot.venueId,
        }));
      }),
    );

    const groups: Array<{ day: number; items: typeof expanded }> = [];
    for (const item of expanded) {
      const last = groups[groups.length - 1];
      if (last && last.day === item.day) {
        last.items.push(item);
      } else {
        groups.push({ day: item.day, items: [item] });
      }
    }
    return groups;
  }, [events, prefs.savedEventIds]);

  const savedCount = prefs.savedEventIds.filter((id) => events.some((ev) => ev.id === id)).length;
  const savedCountLabel =
    savedCount === 1
      ? isHi
        ? '1 सहेजा गया कार्यक्रम'
        : '1 saved event'
      : isHi
        ? `${savedCount} सहेजे गए कार्यक्रम`
        : `${savedCount} saved events`;

  return (
    <div className="stack-md">
      <PageBanner
        title={s.my_schedule_title}
        subtitle={
          isHi
            ? 'आपकी सहेजी गई प्रतियोगिताएँ और कार्यक्रम, दिन-वार व्यवस्थित।'
            : 'Your bookmarked competitions and ceremonies, organised by day.'
        }
        kicker={savedCount > 0 ? savedCountLabel : s.date_pill}
        image="/images/venues/venue_onkar_nath.jpg"
        tone="ganga"
        showBack
        backFallback="/events"
        actions={
          <button
            type="button"
            className="btn btn-sm page-banner-btn"
            onClick={() => navigate('/events')}
          >
            <Calendar size={14} aria-hidden="true" />
            {s.browse_events}
          </button>
        }
      />

      <section className="stack-sm">
        <SectionHeader title={s.my_schedule_title} count={String(savedCount)} />

        {dayGroups.length === 0 ? (
          <div className="fest-card fest-card-muted empty-state stack-sm">
            <p className="m-0 muted-text">{s.no_saved_events}</p>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/events')}
              >
                {s.browse_events}
              </button>
            </div>
          </div>
        ) : (
          <div className="events-day-groups">
            {dayGroups.map((group) => {
              const heading = group.day > 0 ? formatDay(prefs.lang, group.day) : s.to_be_announced;
              const dateLabel = group.day > 0 ? formatEventDate(group.day, prefs.lang) : '';
              const itemCountText =
                group.items.length === 1
                  ? isHi
                    ? '1 स्लॉट'
                    : '1 slot'
                  : isHi
                    ? `${group.items.length} स्लॉट`
                    : `${group.items.length} slots`;

              return (
                <section key={group.day} className="events-day-group" aria-label={heading}>
                  <header className="events-day-heading">
                    <h3 className="events-day-title">{heading}</h3>
                    <div className="events-day-meta">
                      {[dateLabel, itemCountText].filter(Boolean).join(' · ')}
                    </div>
                  </header>

                  <div className="events-timeline-list">
                    {group.items.map((ev) => {
                      const venueName = venueMap.get(ev.venueId)?.name || s.to_be_announced;
                      const catSlug = categorySlug(ev.category) || 'miscellaneous';
                      const catLabel = formatCategory(prefs.lang, ev.category);
                      const primaryTitle = isHi && ev.hindiName ? ev.hindiName : ev.title;
                      const durationText = isCompetitionEvent(ev)
                        ? formatBrochureTiming(ev, '')
                        : ev.durationMin > 0
                          ? formatDuration(prefs.lang, ev.durationMin)
                          : '';
                      const eventHref = `/events/${encodeURIComponent(ev.id)}`;

                      return (
                        <div key={ev.slotKey} className={`events-timeline-item cat-tone-${catSlug}`}>
                          <span className="events-timeline-node" aria-hidden="true" />
                          <article className={`event-card cat-tone-${catSlug}`}>
                            <div className="event-time-badge">
                              <span className="event-time-main">{ev.startTime || 'TBA'}</span>
                              <span className="event-time-day">{heading}</span>
                              {dateLabel ? <span className="event-time-date">{dateLabel}</span> : null}
                            </div>
                            <div className="event-card-body">
                              <div className="event-card-top">
                                <span className="event-cat-kicker">
                                  <CategoryIcon category={ev.category} size={14} />
                                  {catLabel}
                                </span>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  aria-label={s.remove_from_schedule}
                                  onClick={() => toggleSavedEvent(ev.id)}
                                >
                                  <Trash2 size={18} aria-hidden="true" />
                                </button>
                              </div>
                              <a
                                href={eventHref}
                                className="event-card-link"
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(eventHref);
                                }}
                              >
                                <h4 className="event-card-title">{primaryTitle}</h4>
                                {ev.slotLabel ? (
                                  <div className="event-card-hindi">{ev.slotLabel}</div>
                                ) : null}
                                <div className="event-card-meta">
                                  <span className="event-meta-venue">
                                    <MapPin size={14} aria-hidden="true" />
                                    {venueName}
                                  </span>
                                  {durationText ? (
                                    <span className="event-meta-venue">
                                      <Clock size={14} aria-hidden="true" />
                                      {durationText}
                                    </span>
                                  ) : null}
                                </div>
                              </a>
                            </div>
                          </article>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </section>

      <div className="fest-card fest-card-muted fest-card-pad row-between-wrap">
        <p className="m-0 text-xs muted-text flex-1">
          {isHi
            ? 'आपकी समय-सारणी केवल इस डिवाइस के ब्राउज़र में सुरक्षित रहती है।'
            : 'Your saved schedule stays stored locally in this browser.'}
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => navigate('/settings')}
        >
          <Settings size={14} aria-hidden="true" />
          {s.nav_settings}
        </button>
      </div>
    </div>
  );
}
