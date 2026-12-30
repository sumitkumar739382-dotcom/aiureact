import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Bookmark, BookmarkCheck, Check, ChevronDown, MapPin, Phone, Search, Users, X } from 'lucide-react';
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

type FilterMenuKey = 'day' | 'category' | 'venue';

interface TicketFilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
  toneClass?: string;
}

interface TicketFilterDropdownProps {
  id: string;
  label: string;
  value: string;
  selectedLabel: string;
  selectedIcon?: ReactNode;
  selectedToneClass?: string;
  active: boolean;
  open: boolean;
  menuAlign?: 'left' | 'right';
  options: TicketFilterOption[];
  onOpenChange: (nextOpen: boolean) => void;
  onSelect: (value: string) => void;
}

function TicketFilterDropdown({
  id,
  label,
  value,
  selectedLabel,
  selectedIcon,
  selectedToneClass = '',
  active,
  open,
  menuAlign = 'left',
  options,
  onOpenChange,
  onSelect,
}: TicketFilterDropdownProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxRef = useRef<HTMLUListElement | null>(null);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const [focusedIndex, setFocusedIndex] = useState(selectedIndex);

  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const menuId = `${id}-menu`;
  const activeOptionId = open && options[focusedIndex] ? `${id}-opt-${focusedIndex}` : undefined;

  useEffect(() => {
    if (!open) return;
    setFocusedIndex(selectedIndex);
    const frame = window.requestAnimationFrame(() => {
      listboxRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open) return;
    const el = listboxRef.current?.querySelector<HTMLLIElement>(`[data-index="${focusedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, focusedIndex]);

  const closeAndReturnFocus = () => {
    onOpenChange(false);
    triggerRef.current?.focus();
  };

  const commitOption = (optionValue: string) => {
    onSelect(optionValue);
    onOpenChange(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setFocusedIndex(selectedIndex);
        onOpenChange(true);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  const handleListKeyDown = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    if (options.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setFocusedIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[focusedIndex];
      if (target) commitOption(target.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAndReturnFocus();
    } else if (e.key === 'Tab') {
      onOpenChange(false);
    }
  };

  const segmentClass = [
    'ticket-filter-segment',
    active ? 'is-active' : '',
    open ? 'is-open' : '',
    selectedToneClass,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={segmentClass}>
      <button
        ref={triggerRef}
        type="button"
        className="ticket-filter-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-labelledby={`${labelId} ${valueId}`}
        onClick={() => onOpenChange(!open)}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="ticket-filter-copy">
          <span id={labelId} className="ticket-filter-label">
            {label}
          </span>
          <span id={valueId} className="ticket-filter-value">
            {selectedIcon ? <span className="ticket-filter-value-icon">{selectedIcon}</span> : null}
            <span className="ticket-filter-value-text">{selectedLabel}</span>
          </span>
        </span>
        <ChevronDown
          size={17}
          className={open ? 'ticket-filter-chevron is-open' : 'ticket-filter-chevron'}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          ref={listboxRef}
          id={menuId}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={labelId}
          aria-activedescendant={activeOptionId}
          className={`ticket-filter-menu${menuAlign === 'right' ? ' align-right' : ''}`}
          onKeyDown={handleListKeyDown}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isFocused = idx === focusedIndex;
            const optionClass = [
              'ticket-filter-option',
              opt.toneClass || '',
              isSelected ? 'is-selected' : '',
              isFocused ? 'is-focused' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <li
                key={opt.value}
                id={`${id}-opt-${idx}`}
                data-index={idx}
                role="option"
                aria-selected={isSelected}
                className={optionClass}
                onMouseEnter={() => setFocusedIndex(idx)}
                onClick={() => commitOption(opt.value)}
              >
                <span className="ticket-filter-option-main">
                  {opt.icon ? <span className="ticket-filter-option-icon">{opt.icon}</span> : null}
                  <span className="ticket-filter-option-label">{opt.label}</span>
                </span>
                {isSelected ? (
                  <Check size={15} className="ticket-filter-option-check" aria-hidden="true" />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function EventsPage() {
  const { s, route, events, venues, prefs, toggleSavedEvent, filters, setFilters, navigate, staff, openAdminPanel } = useApp();
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const savedSet = new Set(prefs.savedEventIds);
  const [livePerformances, setLivePerformances] = useState<PerformanceItem[]>([]);
  const [openMenu, setOpenMenu] = useState<FilterMenuKey | null>(null);
  const filterPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (filterPanelRef.current && !filterPanelRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [openMenu]);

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
    setOpenMenu(null);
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

  const viewDetailsLabel = `${s.view_details} →`;
  const venueFilterLabel = 'Venue';
  const allVenuesLabel = 'All Venues';
  const clearFiltersLabel = 'Clear filters';
  const myScheduleOptionLabel = `${s.my_schedule_title} (${savedSet.size})`;

  const dayOptions: TicketFilterOption[] = [
    { value: '0', label: s.all_days },
    ...[1, 2, 3, 4, 5].map((day) => ({
      value: String(day),
      label: `${formatDay('en', day)} · ${SHORT_DAY_LABELS_EN[day]}`,
    })),
  ];
  const selectedDayValue = filters.eventDay >= 1 && filters.eventDay <= 5 ? String(filters.eventDay) : '0';
  const selectedDayOption = dayOptions.find((o) => o.value === selectedDayValue) || dayOptions[0];

  const categoryOptions: TicketFilterOption[] = [
    {
      value: 'All',
      label: 'All',
      icon: <CategoryIcon category="All" size={16} />,
      toneClass: 'cat-tone-all',
    },
    {
      value: '__saved__',
      label: myScheduleOptionLabel,
      icon: <CategoryIcon category="saved" size={16} />,
      toneClass: 'cat-tone-saved',
    },
    ...categories
      .filter((cat) => cat !== 'All')
      .map((cat) => {
        const toneSlug = categorySlug(cat) || 'miscellaneous';
        return {
          value: cat,
          label: formatCategory('en', cat),
          icon: <CategoryIcon category={cat} size={16} />,
          toneClass: `cat-tone-${toneSlug}`,
        };
      }),
  ];
  const selectedCategoryValue = filters.eventSavedOnly
    ? '__saved__'
    : filters.eventCategory !== 'All'
      ? filters.eventCategory
      : 'All';
  const selectedCategoryOption =
    categoryOptions.find((o) => o.value === selectedCategoryValue) || categoryOptions[0];
  const isCategoryFilterActive = filters.eventSavedOnly || filters.eventCategory !== 'All';

  const venueOptions: TicketFilterOption[] = [
    { value: '', label: allVenuesLabel },
    ...venuesWithEvents.map((venue) => ({
      value: venue.id,
      label: venue.name,
    })),
  ];
  const selectedVenueLabel = filters.eventVenue
    ? venueMap.get(filters.eventVenue)?.name || allVenuesLabel
    : allVenuesLabel;

  const hasActiveFilters =
    filters.eventDay !== 0 ||
    isCategoryFilterActive ||
    Boolean(filters.eventVenue) ||
    filters.eventSearch.trim().length > 0;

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

      <section ref={filterPanelRef} className="ticket-filter-surface" aria-label="Filter events">
        <div className="ticket-filter-card">
          <TicketFilterDropdown
            id="events-filter-day"
            label="Day"
            value={selectedDayValue}
            selectedLabel={selectedDayOption.label}
            active={filters.eventDay !== 0}
            open={openMenu === 'day'}
            options={dayOptions}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'day' : null)}
            onSelect={(val) => {
              setFilters((f) => ({ ...f, eventDay: Number(val) || 0 }));
            }}
          />

          <div className="ticket-filter-perf" aria-hidden="true">
            <span className="ticket-filter-notch ticket-filter-notch-a" />
            <span className="ticket-filter-notch ticket-filter-notch-b" />
          </div>

          <TicketFilterDropdown
            id="events-filter-category"
            label="Category"
            value={selectedCategoryValue}
            selectedLabel={selectedCategoryOption.label}
            selectedIcon={selectedCategoryOption.icon}
            selectedToneClass={isCategoryFilterActive ? selectedCategoryOption.toneClass : ''}
            active={isCategoryFilterActive}
            open={openMenu === 'category'}
            options={categoryOptions}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'category' : null)}
            onSelect={(val) => {
              if (val === '__saved__') {
                setFilters((f) => ({ ...f, eventSavedOnly: true, eventCategory: 'All' }));
              } else {
                setFilters((f) => ({ ...f, eventSavedOnly: false, eventCategory: val }));
              }
            }}
          />

          <div className="ticket-filter-perf" aria-hidden="true">
            <span className="ticket-filter-notch ticket-filter-notch-a" />
            <span className="ticket-filter-notch ticket-filter-notch-b" />
          </div>

          <TicketFilterDropdown
            id="events-filter-venue"
            label={venueFilterLabel}
            value={filters.eventVenue}
            selectedLabel={selectedVenueLabel}
            active={Boolean(filters.eventVenue)}
            open={openMenu === 'venue'}
            menuAlign="right"
            options={venueOptions}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'venue' : null)}
            onSelect={(val) => {
              setFilters((f) => ({ ...f, eventVenue: val }));
              syncVenueUrl(val);
            }}
          />
        </div>

        {hasActiveFilters ? (
          <div className="ticket-filter-actions">
            <button
              type="button"
              className="ticket-filter-clear"
              onClick={clearAllFilters}
            >
              <X size={14} aria-hidden="true" />
              <span>{clearFiltersLabel}</span>
            </button>
          </div>
        ) : null}
      </section>

      <section className="stack-sm">
        <SectionHeader title={s.nav_events} count={String(filtered.length)} />

        {filtered.length === 0 ? (
          <div className="fest-card fest-card-muted empty-state stack-sm">
            <p className="muted-text m-0">{s.empty_results}</p>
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
