import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, MapPin, Navigation, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VENUE_PHOTOS } from '../data/staticContent';
import { formatVenueCount } from '../i18n/strings';
import {
  BHU_CAMPUS_MAPS_URL,
  formatCoords,
  hasValidCoordinates,
  venueDirectionsHref,
  venueEmbedSrc,
} from '../utils/helpers';
import {
  Breadcrumb,
  EditorialArtwork,
  InfoLine,
  LiveStatusLabel,
  PageTopBar,
  SectionHeader,
} from '../components/ui';

function VenueMapEmbed({
  src,
  title,
  externalHref,
}: {
  src: string;
  title: string;
  externalHref: string;
}) {
  const { s } = useApp();
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setSlow(true);
    }, 9000);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [src, attempt]);

  const handleLoad = () => {
    setLoaded(true);
    setSlow(false);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  };

  return (
    <div className="relative w-full h-[320px] sm:h-[380px] rounded border border-bhu-sand-border overflow-hidden bg-bhu-sand/40">
      {!loaded && (
        <div className="absolute top-0 left-0 right-0 z-10 px-4 py-2 bg-bhu-ivory/95 border-b border-bhu-sand-border flex items-center justify-between gap-3 text-xs font-semibold text-bhu-ink-muted">
          <span>{slow ? s.map_slow_notice : s.map_loading}</span>
          <div className="flex items-center gap-2 shrink-0">
            {slow && (
              <button
                type="button"
                onClick={() => setAttempt((a) => a + 1)}
                className="inline-flex items-center gap-1 text-bhu-maroon font-bold underline underline-offset-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{s.retry_button}</span>
              </button>
            )}
            {externalHref && (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-bhu-indigo font-bold underline underline-offset-2"
              >
                <span>{s.open_in_google_maps}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}
      <iframe
        key={`${src}-${attempt}`}
        src={src}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        onLoad={handleLoad}
        className="w-full h-full border-0"
      />
    </div>
  );
}

export function VenuesPage() {
  const { venues, events, navigate, prefs, s } = useApp();
  const [selectedId, setSelectedId] = useState<string>('campus');

  const selectedVenue = useMemo(
    () => (selectedId === 'campus' ? null : venues.find((v) => v.id === selectedId) || null),
    [selectedId, venues],
  );

  const eventCountByVenue = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      if (ev.venueId) counts.set(ev.venueId, (counts.get(ev.venueId) || 0) + 1);
    }
    return counts;
  }, [events]);

  const mapSrc = venueEmbedSrc(selectedVenue);
  const directionsHref = venueDirectionsHref(selectedVenue) || BHU_CAMPUS_MAPS_URL;
  const mapTitle = selectedVenue ? selectedVenue.name : s.campus_map_title;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageTopBar title={s.nav_venues} />
        <span className="text-sm font-semibold text-bhu-ink-muted tabular-nums">
          {formatVenueCount(prefs.lang, venues.length)}
        </span>
      </div>

      {/* Campus Map & Venue selector */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.campus_map_title} />

        <div
          role="group"
          aria-label={s.venue_selector_label}
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={selectedId === 'campus'}
            onClick={() => setSelectedId('campus')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
              selectedId === 'campus'
                ? 'bg-bhu-maroon text-white border-bhu-maroon'
                : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
            }`}
          >
            {s.bhu_campus_label}
          </button>

          {venues.map((v) => {
            const active = selectedId === v.id;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(v.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-bhu-maroon text-white border-bhu-maroon'
                    : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
                }`}
              >
                {v.name}
              </button>
            );
          })}
        </div>

        <VenueMapEmbed src={mapSrc} title={mapTitle} externalHref={directionsHref} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-bhu-ink-muted">
          <div className="tabular-nums">
            {selectedVenue ? (
              hasValidCoordinates(selectedVenue.lat, selectedVenue.lng) ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-bhu-maroon shrink-0" />
                  <span>{formatCoords(selectedVenue.lat, selectedVenue.lng)}</span>
                </span>
              ) : (
                <span>{s.missing_coordinates_note}</span>
              )
            ) : (
              <span>{s.select_venue_prompt}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            {selectedVenue && (
              <button
                type="button"
                onClick={() => navigate(`/venues/${encodeURIComponent(selectedVenue.id)}`)}
                className="min-h-[44px] inline-flex items-center font-bold text-bhu-maroon underline underline-offset-4 cursor-pointer"
              >
                {s.view_details}
              </button>
            )}
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 font-bold text-bhu-indigo underline underline-offset-4"
            >
              <Navigation className="w-4 h-4" />
              <span>{s.get_directions_google_maps}</span>
            </a>
          </div>
        </div>
      </section>

      {/* Official Venues directory */}
      <section className="flex flex-col gap-4">
        <SectionHeader title={s.all_venues_heading} trailing={formatVenueCount(prefs.lang, venues.length)} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {venues.map((v) => {
            const count = eventCountByVenue.get(v.id) || 0;
            const metaParts: string[] = [];
            if (count > 0) metaParts.push(`${count} ${s.events_count_suffix}`);
            if (v.capacity && v.capacity > 0) metaParts.push(`${v.capacity} ${s.seats_suffix}`);
            if (v.qrOnBrochure) metaParts.push(s.brochure_qr_badge);

            return (
              <article
                key={v.id}
                onClick={() => navigate(`/venues/${encodeURIComponent(v.id)}`)}
                className="group bg-bhu-ivory border border-bhu-sand-border rounded overflow-hidden hover:border-bhu-gold transition-colors cursor-pointer flex flex-col"
              >
                {VENUE_PHOTOS[v.id] ? (
                  <div className="aspect-[16/8] w-full overflow-hidden border-b border-bhu-sand-border bg-bhu-sand/40">
                    <img
                      src={VENUE_PHOTOS[v.id]}
                      alt={v.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  </div>
                ) : (
                  <EditorialArtwork
                    variant="campus"
                    eyebrow={hasValidCoordinates(v.lat, v.lng) ? formatCoords(v.lat, v.lng) : 'BHU Varanasi'}
                    title={v.name}
                    aspect="aspect-[16/8]"
                    className="rounded-none border-0 border-b border-bhu-sand-border"
                  />
                )}
                <div className="p-4 sm:p-5 flex flex-col gap-2 flex-1 justify-between">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-bhu-ink group-hover:text-bhu-maroon transition-colors m-0 leading-snug">
                        {v.name}
                      </h3>
                      <LiveStatusLabel status={v.liveStatus} />
                    </div>
                    {metaParts.length > 0 && (
                      <p className="m-0 text-xs sm:text-sm text-bhu-ink-muted tabular-nums">
                        {metaParts.join(' · ')}
                      </p>
                    )}
                    {v.coordinatorName && (
                      <p className="m-0 text-xs text-bhu-ink-muted">
                        {s.coordinator_heading}: <span className="font-semibold text-bhu-ink">{v.coordinatorName}</span>
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-bhu-maroon underline underline-offset-4 pt-1">
                    {s.view_details}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function VenueDetailPage({ venueId }: { venueId: string }) {
  const { venues, events, navigate, s, officialContent } = useApp();
  const venue = useMemo(() => venues.find((v) => v.id === venueId) || null, [venues, venueId]);

  const hostedEvents = useMemo(
    () => events.filter((ev) => ev.venueId === venueId),
    [events, venueId],
  );

  if (!venue) {
    return (
      <div className="flex flex-col gap-5">
        <Breadcrumb items={[{ label: s.nav_home, href: '/' }, { label: s.nav_venues, href: '/venues' }]} />
        <PageTopBar title={s.nav_venues} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.empty_results}</p>
        </div>
      </div>
    );
  }

  const directionsHref = venueDirectionsHref(venue);
  const mapSrc = venueEmbedSrc(venue);
  const routes = officialContent.howToReach?.options || [];

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_venues, href: '/venues' },
          { label: venue.name },
        ]}
      />

      <PageTopBar title={venue.name} />

      {VENUE_PHOTOS[venue.id] ? (
        <div className="aspect-[16/7] w-full overflow-hidden rounded border border-bhu-sand-border bg-bhu-sand/40">
          <img
            src={VENUE_PHOTOS[venue.id]}
            alt={venue.name}
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <EditorialArtwork
          variant="campus"
          eyebrow={hasValidCoordinates(venue.lat, venue.lng) ? formatCoords(venue.lat, venue.lng) : 'BHU Varanasi'}
          title={venue.name}
          aspect="aspect-[16/7]"
        />
      )}

      <div className="flex flex-wrap items-center gap-4">
        <LiveStatusLabel status={venue.liveStatus} />
        {directionsHref && (
          <a
            href={directionsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark transition-colors"
          >
            <Navigation className="w-4 h-4" />
            <span>{s.get_directions_google_maps}</span>
          </a>
        )}
      </div>

      {/* Info block */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
        <InfoLine
          label={s.coordinator_heading}
          value={venue.coordinatorName || s.to_be_announced}
        />
        {venue.capacity && venue.capacity > 0 ? (
          <InfoLine label={s.capacity_prefix.replace(':', '')} value={`${venue.capacity} ${s.seats_suffix}`} />
        ) : null}
        <InfoLine
          label="Coordinates"
          value={
            hasValidCoordinates(venue.lat, venue.lng)
              ? formatCoords(venue.lat, venue.lng)
              : s.missing_coordinates_note
          }
        />
        {venue.qrOnBrochure && (
          <InfoLine label="Brochure QR" value={s.brochure_qr_badge} />
        )}
      </section>

      {venue.description && (
        <p className="m-0 text-base text-bhu-ink leading-relaxed">{venue.description}</p>
      )}

      {/* Facilities */}
      {venue.facilities && venue.facilities.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.facilities_heading} />
          <p className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">
            {venue.facilities.join(' · ')}
          </p>
        </section>
      )}

      {/* Map embed */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.how_to_reach_heading} />
        <VenueMapEmbed src={mapSrc} title={venue.name} externalHref={directionsHref || BHU_CAMPUS_MAPS_URL} />
        {venue.howToReach && (
          <p className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">{venue.howToReach}</p>
        )}
      </section>

      {/* Events at this venue */}
      {hostedEvents.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.nav_events} trailing={`${hostedEvents.length}`} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {hostedEvents.map((ev) => (
              <a
                key={ev.id}
                href={`/events/${encodeURIComponent(ev.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/events/${encodeURIComponent(ev.id)}`);
                }}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-bhu-sand/35 transition-colors"
              >
                <span className="font-bold text-sm sm:text-base text-bhu-ink">{ev.title}</span>
                <span className="text-xs text-bhu-ink-muted shrink-0 tabular-nums">
                  {[ev.category, ev.startTime].filter(Boolean).join(' · ')}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Travel routes to BHU */}
      {routes.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.travel_routes_heading} />
          {officialContent.howToReach?.mainEntry && (
            <p className="m-0 text-sm text-bhu-ink-muted">{officialContent.howToReach.mainEntry}</p>
          )}
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {routes.map((r, idx) => (
              <div key={idx} className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div>
                  <div className="font-bold text-sm sm:text-base text-bhu-ink">{r.from}</div>
                  {r.via.length > 0 && (
                    <div className="text-xs text-bhu-ink-muted">Via {r.via.join(' · ')}</div>
                  )}
                </div>
                <span className="text-sm font-bold text-bhu-maroon tabular-nums shrink-0">
                  {r.distanceKm} km
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
