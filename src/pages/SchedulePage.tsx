import { useMemo } from 'react';
import { Calendar, Settings, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay, formatDuration } from '../i18n/strings';
import {
  formatBrochureTiming,
  formatEventDate,
  isCompetitionEvent,
  sortEvents,
} from '../utils/helpers';
import { PageBanner, SectionHeader } from '../components/ui';
import { TicketEventCard } from '../components/TicketEventCard';

export function SchedulePage() {
  const { s, events, venues, prefs, toggleSavedEvent, navigate } = useApp();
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
            label:
              ev.slotLabel ||
              (ev.id === 'theatre-one-act-play' && ev.additionalSlots?.length ? 'First 9 plays' : ''),
          },
          ...(ev.additionalSlots || []).map((slot) => ({
            day: slot.day,
            startTime: slot.startTime || ev.startTime,
            venueId: slot.venueId || ev.venueId,
            label: slot.label || '',
          })),
        ];
        return slots.map((slot, idx) => ({
          ...ev,
          slotKey: `${ev.id}-${idx}-${slot.day}-${slot.startTime}`,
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
    savedCount === 1 ? '1 saved event' : `${savedCount} saved events`;

  return (
    <div className="stack-md">
      <PageBanner
        title={s.my_schedule_title}
        subtitle="Your bookmarked competitions and ceremonies, organised by day."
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
          <div className="ticket-list-surface">
            <div className="events-day-groups">
              {dayGroups.map((group) => {
                const heading = group.day > 0 ? formatDay('en', group.day) : s.to_be_announced;
                const dateLabel = group.day > 0 ? formatEventDate(group.day, 'en') : '';
                const itemCountText =
                  group.items.length === 1 ? '1 slot' : `${group.items.length} slots`;

                return (
                  <section key={group.day} className="events-day-group" aria-label={heading}>
                    <header className="events-day-heading">
                      <h3 className="events-day-title">{heading}</h3>
                      <div className="events-day-meta">
                        {[dateLabel, itemCountText].filter(Boolean).join(' · ')}
                      </div>
                    </header>

                    <div className="ticket-card-list">
                      {group.items.map((ev) => {
                        const venueName = venueMap.get(ev.venueId)?.name || s.to_be_announced;
                        const durationText = isCompetitionEvent(ev)
                          ? formatBrochureTiming(ev, '')
                          : ev.durationMin > 0
                            ? formatDuration('en', ev.durationMin)
                            : '';
                        const eventHref = `/events/${encodeURIComponent(ev.id)}`;

                        return (
                          <TicketEventCard
                            key={ev.slotKey}
                            event={ev}
                            venueName={venueName}
                            href={eventHref}
                            onNavigate={navigate}
                            slotLabel={ev.slotLabel}
                            durationText={durationText}
                            actionButton={
                              <button
                                type="button"
                                className="icon-btn ticket-remove-btn"
                                aria-label={s.remove_from_schedule}
                                onClick={() => toggleSavedEvent(ev.id)}
                              >
                                <Trash2 size={17} aria-hidden="true" />
                              </button>
                            }
                          />
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <div className="fest-card fest-card-muted fest-card-pad row-between-wrap">
        <p className="m-0 text-xs muted-text flex-1">
          Your saved schedule stays stored locally in this browser.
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
