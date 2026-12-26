import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  ChevronRight,
  MapPin,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCategory, formatDay, formatDuration } from '../i18n/strings';
import {
  DAY_DATES,
  EVENT_CATEGORIES,
  downloadEventIcs,
  formatBrochureTiming,
  formatEventDate,
  isCompetitionEvent,
  safeTelHref,
} from '../utils/helpers';
import { Breadcrumb, InfoLine, PageTopBar, SectionHeader } from '../components/ui';

export function EventsPage() {
  const { events, venueMap, prefs, navigate, s, toggleSavedEvent } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [day, setDay] = useState<number>(-1);
  const [savedOnly, setSavedOnly] = useState(false);

  const savedSet = useMemo(() => new Set(prefs.savedEventIds), [prefs.savedEventIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (savedOnly && !savedSet.has(ev.id)) return false;
      if (category !== 'All' && ev.category !== category) return false;
      if (day >= 0 && Number(ev.day || 0) !== day) return false;
      if (q) {
        const vName = venueMap.get(ev.venueId)?.name || '';
        const hay = [ev.title, ev.hindiName || '', ev.category, ev.rules, ev.judgingCriteria, vName]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, query, category, day, savedOnly, savedSet, venueMap]);

  const hasFilters = Boolean(query.trim() || category !== 'All' || day >= 0 || savedOnly);

  const resetFilters = () => {
    setQuery('');
    setCategory('All');
    setDay(-1);
    setSavedOnly(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageTopBar title={s.nav_events} />
        <span className="text-sm font-semibold text-bhu-ink-muted tabular-nums">
          {filtered.length} {s.events_count_suffix}
        </span>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-bhu-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={s.search_events}
          aria-label={s.search_events}
          className="w-full min-h-[46px] pl-10 pr-10 py-2.5 bg-bhu-ivory border border-bhu-sand-border rounded text-sm sm:text-base text-bhu-ink placeholder:text-bhu-ink-muted/80 focus:outline-none focus:border-bhu-maroon"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-full text-bhu-ink-muted hover:bg-bhu-sand cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category & Saved filter bar */}
      <div className="flex flex-col gap-2.5">
        <div
          role="group"
          aria-label={s.events_filter_categories}
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={category === 'All' && !savedOnly}
            onClick={() => {
              setCategory('All');
              setSavedOnly(false);
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
              category === 'All' && !savedOnly
                ? 'bg-bhu-maroon text-white border-bhu-maroon'
                : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold hover:bg-bhu-sand/50'
            }`}
          >
            {s.all_categories}
          </button>

          {EVENT_CATEGORIES.map((cat) => {
            const active = category === cat && !savedOnly;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSavedOnly(false);
                  setCategory(active ? 'All' : cat);
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-bhu-maroon text-white border-bhu-maroon'
                    : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold hover:bg-bhu-sand/50'
                }`}
              >
                {formatCategory(prefs.lang, cat)}
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer tabular-nums ${
              savedOnly
                ? 'bg-bhu-indigo text-white border-bhu-indigo'
                : 'bg-bhu-ivory text-bhu-indigo border-bhu-sand-border hover:border-bhu-indigo/50 hover:bg-bhu-sand/50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={savedOnly ? 'currentColor' : 'none'} />
            <span>
              {s.saved_in_schedule} ({prefs.savedEventIds.length})
            </span>
          </button>
        </div>

        {/* Day filter bar */}
        <div
          role="group"
          aria-label={s.events_filter_days}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={day === -1}
            onClick={() => setDay(-1)}
            className={`min-h-[36px] px-3 py-1 rounded text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
              day === -1
                ? 'bg-bhu-sand text-bhu-maroon-dark border-bhu-gold font-bold'
                : 'bg-transparent text-bhu-ink-muted border-bhu-sand-border hover:text-bhu-ink hover:bg-bhu-ivory'
            }`}
          >
            {s.all_days}
          </button>

          {[0, 1, 2, 3, 4, 5].map((d) => {
            const active = day === d;
            const dateStr = d > 0 ? DAY_DATES[d]?.slice(0, 5).replace('-', '/') : '';
            const label =
              d === 0
                ? prefs.lang === 'hi'
                  ? 'तिथि घोषित बाकी'
                  : 'TBA'
                : dateStr
                  ? `${formatDay(prefs.lang, d)} · ${dateStr}`
                  : formatDay(prefs.lang, d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={active}
                onClick={() => setDay(active ? -1 : d)}
                className={`min-h-[36px] px-3 py-1 rounded text-xs sm:text-sm font-semibold border transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-bhu-sand text-bhu-maroon-dark border-bhu-gold font-bold'
                    : 'bg-transparent text-bhu-ink-muted border-bhu-sand-border hover:text-bhu-ink hover:bg-bhu-ivory'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial list */}
      {filtered.length === 0 ? (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center flex flex-col items-center gap-3">
          <p className="m-0 text-sm sm:text-base text-bhu-ink-muted">{s.empty_results}</p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark cursor-pointer"
            >
              {prefs.lang === 'hi' ? 'फ़िल्टर हटाएँ' : 'Clear filters'}
            </button>
          )}
        </div>
      ) : (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {filtered.map((ev) => {
            const saved = savedSet.has(ev.id);
            const venue = venueMap.get(ev.venueId);
            const isComp = isCompetitionEvent(ev);
            const metaParts: string[] = [formatCategory(prefs.lang, ev.category)];
            if (ev.day > 0) metaParts.push(formatDay(prefs.lang, ev.day));
            if (ev.startTime) metaParts.push(ev.startTime);
            if (venue?.name) metaParts.push(venue.name);
            else if (ev.day === 0 && !ev.startTime) metaParts.push(s.to_be_announced);

            const timingText = isComp
              ? formatBrochureTiming(ev, '')
              : ev.durationMin > 0
                ? formatDuration(prefs.lang, ev.durationMin)
                : '';

            return (
              <div
                key={ev.id}
                className="flex items-stretch justify-between gap-2 px-4 sm:px-5 py-3.5 hover:bg-bhu-sand/35 transition-colors"
              >
                <a
                  href={`/events/${encodeURIComponent(ev.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/events/${encodeURIComponent(ev.id)}`);
                  }}
                  className="flex-1 min-w-0 flex flex-col justify-center gap-1 group"
                >
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="font-display text-lg font-bold text-bhu-ink group-hover:text-bhu-maroon transition-colors m-0 leading-snug">
                      {ev.title}
                    </h2>
                    {ev.hindiName && (
                      <span className="text-sm text-bhu-ink-muted font-medium">
                        {ev.hindiName}
                      </span>
                    )}
                  </div>
                  <p className="m-0 text-xs sm:text-sm text-bhu-ink-muted tabular-nums">
                    {metaParts.join(' · ')}
                    {timingText ? ` · ${timingText}` : ''}
                  </p>
                </a>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleSavedEvent(ev.id)}
                    aria-label={saved ? s.remove_from_schedule : s.save_to_schedule}
                    aria-pressed={saved}
                    className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      saved
                        ? 'text-bhu-maroon bg-bhu-maroon-container/60'
                        : 'text-bhu-ink-muted hover:bg-bhu-sand hover:text-bhu-maroon'
                    }`}
                  >
                    <Bookmark className="w-[18px] h-[18px]" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/events/${encodeURIComponent(ev.id)}`)}
                    aria-label={s.view_details}
                    className="hidden sm:inline-flex min-w-[40px] min-h-[40px] items-center justify-center rounded-full text-bhu-ink-muted hover:text-bhu-maroon cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function EventDetailPage({ eventId }: { eventId: string }) {
  const { events, venueMap, prefs, navigate, s, toggleSavedEvent, performersByEvent, showToast } =
    useApp();

  const ev = useMemo(() => events.find((item) => item.id === eventId) || null, [events, eventId]);

  if (!ev) {
    return (
      <div className="flex flex-col gap-5">
        <Breadcrumb items={[{ label: s.nav_home, href: '/' }, { label: s.nav_events, href: '/events' }]} />
        <PageTopBar title={s.nav_events} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.empty_results}</p>
        </div>
      </div>
    );
  }

  const venue = venueMap.get(ev.venueId);
  const saved = prefs.savedEventIds.includes(ev.id);
  const isComp = isCompetitionEvent(ev);
  const performers = performersByEvent[ev.id] || [];
  const telHref = safeTelHref(ev.coordinatorPhone);

  const metaParts: string[] = [formatCategory(prefs.lang, ev.category)];
  if (ev.day > 0) {
    const dateFull = formatEventDate(ev.day, prefs.lang);
    metaParts.push(dateFull ? `${formatDay(prefs.lang, ev.day)} (${dateFull})` : formatDay(prefs.lang, ev.day));
  }
  if (ev.startTime) metaParts.push(ev.startTime);

  const handleDownloadIcs = () => {
    downloadEventIcs(ev, venue?.name || 'Banaras Hindu University, Varanasi');
    showToast(prefs.lang === 'hi' ? 'कैलेंडर फ़ाइल डाउनलोड हुई' : 'Calendar file downloaded (.ics)', 'success');
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_events, href: '/events' },
          { label: ev.title },
        ]}
      />

      <div className="flex flex-col gap-2">
        <PageTopBar title={ev.title} />
        {ev.hindiName && (
          <p className="m-0 text-lg text-bhu-ink-muted font-medium pl-12">{ev.hindiName}</p>
        )}
        <p className="m-0 text-sm font-semibold text-bhu-maroon pl-12 tabular-nums">
          {metaParts.join(' · ')}
        </p>
      </div>

      {/* Primary actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => toggleSavedEvent(ev.id)}
          aria-pressed={saved}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded text-sm font-bold border transition-colors cursor-pointer ${
            saved
              ? 'bg-bhu-maroon text-white border-bhu-maroon hover:bg-bhu-maroon-dark'
              : 'bg-bhu-ivory text-bhu-maroon border-bhu-maroon hover:bg-bhu-sand/60'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
          <span>{saved ? s.saved_in_schedule : s.save_to_schedule}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadIcs}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded bg-bhu-ivory text-bhu-indigo border border-bhu-indigo/40 text-sm font-bold hover:bg-bhu-indigo/5 transition-colors cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4" />
          <span>{s.add_to_calendar}</span>
        </button>
      </div>
      <p className="m-0 -mt-3 text-xs text-bhu-ink-muted">{s.reminder_note}</p>

      {/* Description */}
      {ev.description && (
        <p className="m-0 text-base text-bhu-ink leading-relaxed max-w-3xl">{ev.description}</p>
      )}

      {/* Participation & Timing metadata grid */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-4">
        <SectionHeader title={isComp ? s.participation_heading : s.program_schedule_heading} />
        <dl className="m-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          <InfoLine
            label={s.venue_heading}
            value={venue?.name || s.to_be_announced}
          />
          <InfoLine
            label={s.time_allowed_label}
            value={formatBrochureTiming(ev, s.to_be_announced)}
          />
          {ev.setupMinutes != null && ev.setupMinutes > 0 && (
            <InfoLine
              label={s.setup_time_label}
              value={formatDuration(prefs.lang, ev.setupMinutes)}
            />
          )}
          {isComp && ev.maxParticipants > 0 && (
            <InfoLine label={s.max_participants_label} value={String(ev.maxParticipants)} />
          )}
          {isComp && ev.maxAccompanists > 0 && (
            <InfoLine label={s.max_accompanists_label} value={String(ev.maxAccompanists)} />
          )}
          {isComp && ev.maxTotal > 0 && (
            <InfoLine label={s.max_total_label} value={String(ev.maxTotal)} />
          )}
          {isComp && ev.entriesPerUniversity > 0 && (
            <InfoLine label={s.entries_per_uni_label} value={String(ev.entriesPerUniversity)} />
          )}
        </dl>

        {venue && (
          <div className="pt-2 border-t border-bhu-sand-border/80">
            <button
              type="button"
              onClick={() => navigate(`/venues/${encodeURIComponent(venue.id)}`)}
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-bold text-bhu-maroon hover:text-bhu-maroon-dark underline underline-offset-4 cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              <span>{venue.name}</span>
            </button>
          </div>
        )}
      </section>

      {/* Rules */}
      {ev.rules && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.rules_heading} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 text-sm sm:text-base text-bhu-ink leading-relaxed whitespace-pre-line">
            {ev.rules}
          </div>
        </section>
      )}

      {/* Judging Criteria */}
      {ev.judgingCriteria && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.judging_heading} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 text-sm sm:text-base text-bhu-ink leading-relaxed whitespace-pre-line">
            {ev.judgingCriteria}
          </div>
        </section>
      )}

      {/* Coordinator */}
      {(ev.coordinatorName || ev.coordinatorPhone) && (
        <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold text-bhu-maroon">{s.coordinator_heading}</span>
            <span className="text-base font-bold text-bhu-ink">
              {ev.coordinatorName || s.to_be_announced}
            </span>
          </div>
          {telHref && (
            <a
              href={telHref}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded bg-bhu-sand/80 hover:bg-bhu-sand text-bhu-maroon text-sm font-bold tabular-nums self-start sm:self-auto"
            >
              <Phone className="w-4 h-4" />
              <span>{ev.coordinatorPhone}</span>
            </a>
          )}
        </section>
      )}

      {/* Performer order list (when populated remotely) */}
      {performers.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={prefs.lang === 'hi' ? 'प्रस्तुति क्रम' : 'Performer Order'} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {performers.map((p, idx) => (
              <div
                key={p.id || idx}
                className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded bg-bhu-sand text-bhu-maroon-dark font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                    {p.order}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-bhu-ink truncate">{p.name}</div>
                    <div className="text-xs text-bhu-ink-muted truncate">{p.university}</div>
                  </div>
                </div>
                <span className="text-xs font-bold text-bhu-maroon whitespace-nowrap shrink-0">
                  {p.status === 'live'
                    ? s.status_live
                    : p.status === 'done'
                      ? s.status_done
                      : s.status_upcoming}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
