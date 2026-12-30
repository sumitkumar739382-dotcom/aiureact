import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, MapPin, Phone, Search, SlidersHorizontal, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCategory, formatDay, formatDuration } from '../i18n/strings';
import { fetchLivePerformances, fetchPerformancesByEvent, isSupabaseConfigured } from '../services/api';
import type { PerformanceItem, PerformanceStatus } from '../types';
import {
  EVENT_CATEGORIES,
  RoleGuard,
  categorySlug,
  formatBrochureTiming,
  formatEventDate,
  isCompetitionEvent,
  safeTelHref,
  sortEvents,
} from '../utils/helpers';
import { CategoryBadge, CategoryIcon, InfoLine, PageBanner, SectionHeader, ShareButton } from '../components/ui';
import { TicketEventCard } from '../components/TicketEventCard';
import { dedupePoll, isTabActiveAndOnline, serializeForCompare } from '../utils/polling';

const SHORT_DAY_LABELS_EN: Record<number, string> = {
  1: '6 Jan',
  2: '7 Jan',
  3: '8 Jan',
  4: '9 Jan',
  5: '10 Jan',
};

function scrollActiveChipHorizontally(row: HTMLDivElement | null, chip?: HTMLButtonElement | null) {
  if (!row || row.scrollWidth <= row.clientWidth) return;
  const target = chip ?? row.querySelector<HTMLButtonElement>('.chip.active');
  if (!target) return;
  const rowRect = row.getBoundingClientRect();
  const chipRect = target.getBoundingClientRect();
  const desiredLeft =
    row.scrollLeft + (chipRect.left - rowRect.left) - (rowRect.width - chipRect.width) / 2;
  row.scrollTo({ left: Math.max(0, desiredLeft), behavior: 'smooth' });
}

export function EventsPage() {
  const { s, route, events, venues, prefs, toggleSavedEvent, filters, setFilters, navigate, staff, openAdminPanel } = useApp();
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const savedSet = new Set(prefs.savedEventIds);
  const [livePerformances, setLivePerformances] = useState<PerformanceItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const lastLiveHashRef = useRef('');

  const loadLiveEvents = useCallback(async (force = false) => {
    if (!isSupabaseConfigured() || !isTabActiveAndOnline()) return;
    try {
      const rows = await dedupePoll(
        'live-performances',
        () => fetchLivePerformances(),
        { minIntervalMs: 8_000, force },
      );
      if (!rows) return;
      const nextHash = serializeForCompare(rows);
      if (nextHash && lastLiveHashRef.current === nextHash) return;
      if (nextHash) lastLiveHashRef.current = nextHash;
      setLivePerformances(rows);
    } catch {
      // Keep last known live events on transient failures
    }
  }, []);

  useEffect(() => {
    void loadLiveEvents();
    const interval = window.setInterval(() => {
      if (isTabActiveAndOnline()) {
        void loadLiveEvents();
      }
    }, 25_000);
    const onVisibility = () => {
      if (isTabActiveAndOnline()) {
        void loadLiveEvents();
      }
    };
    const onOnline = () => {
      if (document.visibilityState === 'visible') {
        void loadLiveEvents(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [loadLiveEvents]);

  const liveEventIds = new Set(livePerformances.map((p) => p.eventId));

  const eventVenueIds = new Set<string>();
  for (const ev of events) {
    if (ev.venueId) eventVenueIds.add(ev.venueId);
    for (const slot of ev.additionalSlots || []) {
      if (slot.venueId) eventVenueIds.add(slot.venueId);
    }
  }
  const venuesWithEvents = venues
    .filter((v) => eventVenueIds.has(v.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const extraCategories = Array.from(
    new Set(
      events
        .map((e) => e.category)
        .filter((c) => c && !(EVENT_CATEGORIES as readonly string[]).includes(c)),
    ),
  );
  const categories = ['All', ...EVENT_CATEGORIES, ...extraCategories];
  const dayRowRef = useRef<HTMLDivElement | null>(null);
  const catRowRef = useRef<HTMLDivElement | null>(null);
  const venueRowRef = useRef<HTMLDivElement | null>(null);
  const lastVenueParamRef = useRef<string | null>(null);

  // Preselect venue when opened via /events?venue=<venue id>
  useEffect(() => {
    const params = new URLSearchParams(route.search || '');
    const rawVenue = params.get('venue')?.trim() || '';
    if (!rawVenue) {
      lastVenueParamRef.current = '';
      return;
    }
    if (lastVenueParamRef.current === rawVenue) return;
    if (venueMap.has(rawVenue) || eventVenueIds.has(rawVenue)) {
      lastVenueParamRef.current = rawVenue;
      setFilters((f) => (f.eventVenue === rawVenue ? f : { ...f, eventVenue: rawVenue }));
    }
  }, [route.search, venues, events, setFilters]);

  useEffect(() => {
    scrollActiveChipHorizontally(dayRowRef.current);
  }, [filters.eventDay]);

  useEffect(() => {
    scrollActiveChipHorizontally(catRowRef.current);
  }, [filters.eventCategory, filters.eventSavedOnly]);

  useEffect(() => {
    scrollActiveChipHorizontally(venueRowRef.current);
  }, [filters.eventVenue]);

  const syncVenueUrl = useCallback((nextVenueId: string) => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('venue') && !nextVenueId) return;
    if (nextVenueId) {
      if (params.has('venue')) {
        params.set('venue', nextVenueId);
        lastVenueParamRef.current = nextVenueId;
        window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
      }
    } else if (params.has('venue')) {
      params.delete('venue');
      lastVenueParamRef.current = '';
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters((f) => ({
      ...f,
      eventSearch: '',
      eventCategory: 'All',
      eventDay: 0,
      eventVenue: '',
      eventSavedOnly: false,
    }));
    syncVenueUrl('');
  }, [setFilters, syncVenueUrl]);

  const q = filters.eventSearch.trim().toLowerCase();
  const displayEntries = sortEvents(
    events.flatMap((ev) => {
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

  const filtered = displayEntries.filter((ev) => {
    if (filters.eventSavedOnly && !savedSet.has(ev.id)) return false;
    if (filters.eventCategory !== 'All' && ev.category !== filters.eventCategory) return false;
    if (filters.eventDay !== 0 && ev.day !== filters.eventDay) return false;
    if (filters.eventVenue && ev.venueId !== filters.eventVenue) return false;
    if (q) {
      const vName = venueMap.get(ev.venueId)?.name || '';
      const hay = [
        ev.title,
        ev.category,
        ev.description,
        ev.rules,
        ev.slotLabel,
        vName,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const scheduleLabel = `Schedule (${savedSet.size})`;
  const viewDetailsLabel = `${s.view_details} →`;
  const venueFilterLabel = 'Venue';
  const allVenuesLabel = 'All Venues';
  const clearFiltersLabel = 'Clear filters';
  const filtersButtonLabel = 'Filters';
  const drawerActiveCount =
    (filters.eventSavedOnly ? 1 : 0) +
    (!filters.eventSavedOnly && filters.eventCategory !== 'All' ? 1 : 0) +
    (filters.eventVenue ? 1 : 0);

  const activeFilterSummary = [
    filters.eventSavedOnly ? s.my_schedule_title : '',
    !filters.eventSavedOnly && filters.eventCategory !== 'All'
      ? formatCategory('en', filters.eventCategory)
      : '',
    filters.eventVenue ? venueMap.get(filters.eventVenue)?.name || '' : '',
  ].filter(Boolean);

  const dayGroups = useMemo(() => {
    const groups: Array<{ day: number; items: typeof filtered }> = [];
    for (const item of filtered) {
      const last = groups[groups.length - 1];
      if (last && last.day === item.day) {
        last.items.push(item);
      } else {
        groups.push({ day: item.day, items: [item] });
      }
    }
    return groups;
  }, [filtered]);

  const activeBannerCategory =
    !filters.eventSavedOnly && filters.eventCategory !== 'All'
      ? categorySlug(filters.eventCategory)
      : '';

  const renderCategoryButtons = (inDrawer: boolean) => (
    <>
      {(() => {
        const allActive = !filters.eventSavedOnly && filters.eventCategory === 'All';
        const allLabel = 'All';
        return (
          <button
            key="All"
            type="button"
            className={`chip chip-cat cat-tone-all${allActive ? ' active' : ''}`}
            aria-pressed={allActive}
            onClick={(e) => {
              setFilters((f) => ({ ...f, eventCategory: 'All', eventSavedOnly: false }));
              if (!inDrawer) scrollActiveChipHorizontally(catRowRef.current, e.currentTarget);
            }}
          >
            <CategoryIcon category="All" size={15} />
            {allLabel}
          </button>
        );
      })()}
      <button
        type="button"
        className={`chip chip-cat cat-tone-saved${filters.eventSavedOnly ? ' active' : ''}`}
        aria-pressed={filters.eventSavedOnly}
        onClick={(e) => {
          setFilters((f) => ({ ...f, eventSavedOnly: !f.eventSavedOnly }));
          if (!inDrawer) scrollActiveChipHorizontally(catRowRef.current, e.currentTarget);
        }}
      >
        <CategoryIcon category="saved" size={15} />
        {scheduleLabel}
      </button>
      {categories
        .filter((cat) => cat !== 'All')
        .map((cat) => {
          const active = !filters.eventSavedOnly && filters.eventCategory === cat;
          const toneSlug = categorySlug(cat) || 'miscellaneous';
          const label = formatCategory('en', cat);
          return (
            <button
              key={cat}
              type="button"
              className={`chip chip-cat cat-tone-${toneSlug}${active ? ' active' : ''}`}
              aria-pressed={active}
              onClick={(e) => {
                setFilters((f) => ({ ...f, eventCategory: cat, eventSavedOnly: false }));
                if (!inDrawer) scrollActiveChipHorizontally(catRowRef.current, e.currentTarget);
              }}
            >
              <CategoryIcon category={cat} size={15} />
              {label}
            </button>
          );
        })}
    </>
  );

  const renderVenueButtons = (inDrawer: boolean) => (
    <>
      <button
        type="button"
        className={!filters.eventVenue ? 'chip active' : 'chip'}
        aria-pressed={!filters.eventVenue}
        onClick={(e) => {
          setFilters((f) => ({ ...f, eventVenue: '' }));
          syncVenueUrl('');
          if (!inDrawer) scrollActiveChipHorizontally(venueRowRef.current, e.currentTarget);
        }}
      >
        {allVenuesLabel}
      </button>
      {venuesWithEvents.map((venue) => {
        const active = filters.eventVenue === venue.id;
        return (
          <button
            key={venue.id}
            type="button"
            className={active ? 'chip active' : 'chip'}
            aria-pressed={active}
            onClick={(e) => {
              setFilters((f) => ({ ...f, eventVenue: venue.id }));
              syncVenueUrl(venue.id);
              if (!inDrawer) scrollActiveChipHorizontally(venueRowRef.current, e.currentTarget);
            }}
          >
            {venue.name}
          </button>
        );
      })}
    </>
  );

  return (
    <div className="stack-md">
      <PageBanner
        title={s.nav_events}
        subtitle={s.events_banner_sub}
        kicker={`${events.length} ${s.events_count_suffix} · ${s.date_pill}`}
        image="/images/venues/venue_onkar_nath.jpg"
        tone="violet"
        categoryTone={activeBannerCategory}
        actions={
          staff && !staff.disabled ? (
            <>
              {RoleGuard.canManageLiveStatus(staff.role, staff.disabled) ? (
                <button
                  type="button"
                  className="btn btn-sm page-banner-btn"
                  onClick={() => openAdminPanel({ tab: 'live_status' })}
                >
                  Manage Sequence
                </button>
              ) : null}
              {RoleGuard.canManageAll(staff.role, staff.disabled) ? (
                <button
                  type="button"
                  className="btn btn-sm page-banner-btn"
                  onClick={() => openAdminPanel({ tab: 'events' })}
                >
                  Edit Events
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      <div className="search-box">
        <label htmlFor="events-search" className="sr-only">
          {s.search_events}
        </label>
        <span className="search-box-icon" aria-hidden="true">
          <Search size={17} />
        </span>
        <input
          id="events-search"
          type="search"
          className="input-field"
          placeholder={s.search_events}
          value={filters.eventSearch}
          onChange={(e) => setFilters((f) => ({ ...f, eventSearch: e.target.value }))}
        />
      </div>

      <section className="events-filters events-filters-sticky" aria-label={s.nav_events}>
        <div className="events-filter-day-bar">
          <div className="events-filter-group events-filter-group-day">
            <span className="events-filter-label" aria-hidden="true">
              Day
            </span>
            <div ref={dayRowRef} className="chip-row events-filter-row" role="group" aria-label={s.all_days}>
              <button
                type="button"
                className={filters.eventDay === 0 ? 'chip active' : 'chip'}
                aria-pressed={filters.eventDay === 0}
                onClick={(e) => {
                  setFilters((f) => ({ ...f, eventDay: 0 }));
                  scrollActiveChipHorizontally(dayRowRef.current, e.currentTarget);
                }}
              >
                {s.all_days}
              </button>
              {[1, 2, 3, 4, 5].map((day) => {
                const active = filters.eventDay === day;
                const shortDate = SHORT_DAY_LABELS_EN[day];
                const desktopLabel = `${formatDay('en', day)}${shortDate ? ` · ${shortDate}` : ''}`;
                return (
                  <button
                    key={day}
                    type="button"
                    className={active ? 'chip active' : 'chip'}
                    aria-pressed={active}
                    onClick={(e) => {
                      setFilters((f) => ({ ...f, eventDay: day }));
                      scrollActiveChipHorizontally(dayRowRef.current, e.currentTarget);
                    }}
                  >
                    <span className="chip-label-desktop">{desktopLabel}</span>
                    <span className="chip-label-mobile">{shortDate}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className={drawerActiveCount > 0 ? 'events-mobile-filter-btn active' : 'events-mobile-filter-btn'}
            aria-expanded={drawerOpen}
            aria-controls="events-filter-drawer"
            onClick={() => setDrawerOpen(true)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>{filtersButtonLabel}</span>
            {drawerActiveCount > 0 ? (
              <span className="events-filter-count" aria-label={`${drawerActiveCount} active`}>
                {drawerActiveCount}
              </span>
            ) : null}
          </button>
        </div>

        <div className="events-filters-desktop-groups">
          <div className="events-filter-divider" aria-hidden="true" />

          <div className="events-filter-group">
            <span className="events-filter-label" aria-hidden="true">
              Category
            </span>
            <div ref={catRowRef} className="chip-row events-filter-row" role="group" aria-label={s.all_categories}>
              {renderCategoryButtons(false)}
            </div>
          </div>
          <div className="events-filter-divider" aria-hidden="true" />

          <div className="events-filter-group">
            <span className="events-filter-label" aria-hidden="true">
              {venueFilterLabel}
            </span>
            <div ref={venueRowRef} className="chip-row events-filter-row" role="group" aria-label={venueFilterLabel}>
              {renderVenueButtons(false)}
            </div>
          </div>
        </div>
      </section>

      {activeFilterSummary.length > 0 ? (
        <div className="events-active-summary" aria-live="polite">
          <span className="events-active-summary-text">
            {activeFilterSummary.join(' · ')}
          </span>
          <button
            type="button"
            className="text-link text-xs font-semibold events-summary-clear"
            onClick={clearAllFilters}
          >
            {clearFiltersLabel}
          </button>
        </div>
      ) : null}

      {drawerOpen ? (
        <div
          className="modal-backdrop events-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={filtersButtonLabel}
          id="events-filter-drawer"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="events-drawer-panel">
            <div className="events-drawer-header">
              <h2 className="m-0 font-display text-lg">Filter Events</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="events-drawer-body stack-md">
              <div className="stack-xs">
                <span className="events-drawer-label">Category</span>
                <div className="chip-row" role="group" aria-label={s.all_categories}>
                  {renderCategoryButtons(true)}
                </div>
              </div>

              <div className="divider" aria-hidden="true" />

              <div className="stack-xs">
                <span className="events-drawer-label">{venueFilterLabel}</span>
                <div className="chip-row" role="group" aria-label={venueFilterLabel}>
                  {renderVenueButtons(true)}
                </div>
              </div>
            </div>

            <div className="events-drawer-footer">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={clearAllFilters}
              >
                {clearFiltersLabel}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setDrawerOpen(false)}
              >
                {`Show ${filtered.length} events`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <section className="stack-sm">
        <SectionHeader title={s.nav_events} count={String(filtered.length)} />

        {filtered.length === 0 ? (
          <div className="fest-card fest-card-muted empty-state stack-sm">
            <p className="muted-text m-0">{s.empty_results}</p>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={clearAllFilters}
              >
                {clearFiltersLabel}
              </button>
            </div>
          </div>
        ) : (
          <div className="ticket-list-surface">
            <div className="events-day-groups">
              {dayGroups.map((group) => {
                const heading = group.day > 0 ? formatDay('en', group.day) : s.to_be_announced;
                const dateLabel = group.day > 0 ? formatEventDate(group.day, 'en') : '';
                const countLabel =
                  group.items.length === 1 ? '1 event' : `${group.items.length} events`;

                return (
                  <section key={group.day} className="events-day-group" aria-label={heading}>
                    <header className="events-day-heading">
                      <h3 className="events-day-title">{heading}</h3>
                      <div className="events-day-meta">
                        {[dateLabel, countLabel].filter(Boolean).join(' · ')}
                      </div>
                    </header>

                    <div className="ticket-card-list">
                      {group.items.map((ev) => {
                        const venueName = venueMap.get(ev.venueId)?.name || s.to_be_announced;
                        const isSaved = savedSet.has(ev.id);
                        const durationText = isCompetitionEvent(ev)
                          ? formatBrochureTiming(ev, '')
                          : ev.durationMin > 0
                            ? formatDuration('en', ev.durationMin)
                            : '';
                        const eventHref = `/events/${encodeURIComponent(ev.id)}`;
                        const isLiveNow = liveEventIds.has(ev.id);

                        return (
                          <TicketEventCard
                            key={ev.slotKey}
                            event={ev}
                            venueName={venueName}
                            href={eventHref}
                            onNavigate={navigate}
                            isLiveNow={isLiveNow}
                            slotLabel={ev.slotLabel}
                            durationText={durationText}
                            showViewDetails
                            viewDetailsLabel={viewDetailsLabel}
                            actionButton={
                              <button
                                type="button"
                                className={isSaved ? 'icon-btn event-save-btn saved' : 'icon-btn event-save-btn'}
                                aria-label={isSaved ? s.saved_in_schedule : s.save_to_schedule}
                                aria-pressed={isSaved}
                                onClick={() => toggleSavedEvent(ev.id)}
                              >
                                {isSaved ? (
                                  <BookmarkCheck size={19} aria-hidden="true" />
                                ) : (
                                  <Bookmark size={19} aria-hidden="true" />
                                )}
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
    </div>
  );
}

export function EventDetailPage({ eventId }: { eventId: string }) {
  const { s, events, venues, prefs, toggleSavedEvent, navigate, staff, openAdminPanel } = useApp();
  const ev = events.find((e) => e.id === eventId);
  const [performances, setPerformances] = useState<PerformanceItem[]>([]);

  const lastPerfHashRef = useRef('');

  const loadPerformances = useCallback(async (force = false) => {
    if (!isSupabaseConfigured() || !eventId || !isTabActiveAndOnline()) return;
    try {
      const rows = await dedupePoll(
        `event-perf:${eventId}`,
        () => fetchPerformancesByEvent(eventId),
        { minIntervalMs: 8_000, force },
      );
      if (!rows) return;
      const nextHash = serializeForCompare(rows);
      if (nextHash && lastPerfHashRef.current === nextHash) return;
      if (nextHash) lastPerfHashRef.current = nextHash;
      setPerformances(rows);
    } catch {
      // Keep last known lineup on transient network failures
    }
  }, [eventId]);

  useEffect(() => {
    lastPerfHashRef.current = '';
    setPerformances([]);
    void loadPerformances(true);
    const interval = window.setInterval(() => {
      if (isTabActiveAndOnline()) {
        void loadPerformances();
      }
    }, 25_000);
    const onVisibility = () => {
      if (isTabActiveAndOnline()) {
        void loadPerformances();
      }
    };
    const onOnline = () => {
      if (document.visibilityState === 'visible') {
        void loadPerformances(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [loadPerformances]);

  const statusLabel = (st: PerformanceStatus) => {
    if (st === 'live') return s.status_live;
    if (st === 'done') return s.status_done;
    return s.status_upcoming;
  };

  if (!ev) {
    return (
      <div className="stack-md">
        <PageBanner
          title={s.nav_events}
          subtitle={s.events_banner_sub}
          image="/images/venues/venue_onkar_nath.jpg"
          tone="violet"
          showBack
          backFallback="/events"
        />
        <div className="fest-card fest-card-pad empty-state">{s.empty_results}</div>
      </div>
    );
  }

  const venue = venues.find((v) => v.id === ev.venueId);
  const venueName = venue?.name || s.to_be_announced;
  const isSaved = prefs.savedEventIds.includes(ev.id);
  const catLabel = formatCategory('en', ev.category);
  const dateLabel = ev.day > 0 ? formatEventDate(ev.day, 'en') : '';
  const schedulePill =
    ev.day > 0
      ? `${formatDay('en', ev.day)}${dateLabel ? ` (${dateLabel})` : ''}`
      : s.to_be_announced;
  const durationPill =
    ev.minMinutes || ev.maxMinutes
      ? formatBrochureTiming(ev, s.to_be_announced)
      : ev.durationMin > 0
        ? formatDuration('en', ev.durationMin)
        : s.to_be_announced;

  return (
    <div className="stack-md">
      <PageBanner
        title={ev.title}
        subtitle={schedulePill}
        kicker={[catLabel, durationPill].filter(Boolean).join(' · ')}
        image="/images/venues/venue_onkar_nath.jpg"
        tone="violet"
        categoryTone={categorySlug(ev.category)}
        showBack
        backFallback="/events"
      />

      <div className="editorial-doc">
        <section className="editorial-doc-section editorial-doc-highlight">
          <div className="chip-row">
            <CategoryBadge category={ev.category} label={catLabel} />
            <span className="editorial-tag">{schedulePill}</span>
            <span className="editorial-tag">{durationPill}</span>
          </div>

          <div className="stack-xs">
            <h2 className="editorial-detail-title">{ev.title}</h2>
          </div>

          {ev.description ? (
            <p className="editorial-prose-p prose-measure">{ev.description}</p>
          ) : null}

          <div className="mt-xs row-wrap">
            <button
              type="button"
              className={isSaved ? 'btn btn-secondary' : 'btn btn-primary'}
              onClick={() => toggleSavedEvent(ev.id)}
            >
              {isSaved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
              {isSaved ? s.saved_in_schedule : s.save_to_schedule}
            </button>
            <ShareButton
              title={ev.title}
              text={`${ev.title} — ${schedulePill} at ${venueName} (Kashi Yuva Mahotsav 2027)`}
              path={`/events/${encodeURIComponent(ev.id)}`}
            />
            {staff && RoleGuard.canManageLiveStatus(staff.role, staff.disabled) ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => openAdminPanel({ tab: 'live_status', eventId: ev.id })}
              >
                Manage Sequence
              </button>
            ) : null}
            {staff && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => openAdminPanel({ tab: 'events', editId: ev.id })}
              >
                Edit Event
              </button>
            ) : null}
          </div>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title={s.venue_heading} icon={<MapPin size={18} aria-hidden="true" />} />
          <div className="editorial-kv-block prose-measure">
            <InfoLine label="Day & Date" value={schedulePill} />
            <InfoLine label="Time" value={ev.startTime || s.to_be_announced} />
            {(ev.additionalSlots || []).map((slot, idx) => {
              const extraDate = slot.day > 0 ? formatEventDate(slot.day, 'en') : '';
              const extraDay = slot.day > 0 ? formatDay('en', slot.day) : '';
              const extraText = [
                `${extraDay}${extraDate ? ` (${extraDate})` : ''}`,
                slot.startTime,
                slot.label,
              ]
                .filter(Boolean)
                .join(' · ');
              return <InfoLine key={`${slot.day}-${idx}`} label="Also on" value={extraText} />;
            })}
            <InfoLine label={s.venue_heading} value={venueName} />
          </div>
          {venue ? (
            <div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigate(`/venues/${encodeURIComponent(venue.id)}`)}
              >
                {s.view_details}
              </button>
            </div>
          ) : null}
        </section>

        <section className="editorial-doc-section" aria-label={s.live_lineup_heading}>
          <div className="row-between-wrap">
            <SectionHeader
              title={s.live_lineup_heading}
              count={performances.length > 0 ? String(performances.length) : undefined}
            />
            {performances.length > 0 ? (
              <span className="text-xs muted-text">{s.live_refreshing_hint}</span>
            ) : null}
          </div>
          {performances.length === 0 ? (
            <p className="editorial-prose-p editorial-prose-muted prose-measure">
              {s.live_lineup_empty}
            </p>
          ) : (
            <div className="perf-list">
              {performances.map((team, idx) => {
                const rowCls =
                  team.status === 'live'
                    ? 'perf-row perf-row-live'
                    : team.status === 'done'
                      ? 'perf-row perf-row-done'
                      : 'perf-row';
                return (
                  <div key={team.id} className={rowCls}>
                    <div className="perf-row-main">
                      <span className="perf-pos">#{idx + 1}</span>
                      <div className="stack-xs flex-1 min-w-0">
                        <div className="font-bold">{team.universityName}</div>
                        {team.notes ? <div className="text-xs muted-text">{team.notes}</div> : null}
                      </div>
                      <span className={`perf-badge perf-badge-${team.status}`}>
                        {team.status === 'live' ? (
                          <span className="perf-live-dot" aria-hidden="true" />
                        ) : null}
                        {statusLabel(team.status)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {isCompetitionEvent(ev) ? (
          <section className="editorial-doc-section">
            <SectionHeader title={s.participation_heading} icon={<Users size={18} aria-hidden="true" />} />
            <div className="editorial-kv-block prose-measure">
              <InfoLine label="Max Participants" value={ev.maxParticipants > 0 ? ev.maxParticipants : 'TBA'} />
              <InfoLine label="Max Accompanists" value={ev.maxAccompanists} />
              <InfoLine label="Max Total" value={ev.maxTotal > 0 ? ev.maxTotal : 'TBA'} />
              <InfoLine label="Duration" value={durationPill} />
              {ev.setupMinutes != null && ev.setupMinutes > 0 ? (
                <InfoLine label="Setup Time" value={formatDuration('en', ev.setupMinutes)} />
              ) : null}
              <InfoLine label="Entries per University" value={ev.entriesPerUniversity} />
            </div>
          </section>
        ) : null}

        {ev.rules ? (
          <section className="editorial-doc-section">
            <SectionHeader title={s.rules_heading} />
            <p className="editorial-prose-p pre-wrap prose-measure">{ev.rules}</p>
          </section>
        ) : null}

        {ev.judgingCriteria ? (
          <section className="editorial-doc-section">
            <SectionHeader title={s.judging_heading} />
            <p className="editorial-prose-p pre-wrap prose-measure">{ev.judgingCriteria}</p>
          </section>
        ) : null}

        {ev.coordinatorName || ev.coordinatorPhone ? (
          <section className="editorial-doc-section">
            <SectionHeader title={s.coordinator_heading} />
            {ev.coordinatorName ? <div className="font-bold">{ev.coordinatorName}</div> : null}
            {ev.coordinatorPhone ? (
              <div>
                <a href={safeTelHref(ev.coordinatorPhone)} className="btn btn-outline btn-sm">
                  <Phone size={15} aria-hidden="true" />
                  {s.call_now} · {ev.coordinatorPhone}
                </a>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
