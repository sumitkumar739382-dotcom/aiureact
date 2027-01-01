import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Compass, ExternalLink, MapPin, Navigation, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { getVenuePhotoUrl } from '../data/staticContent';
import {
  RoleGuard,
  formatCoords,
  formatEventDate,
  hasValidCoordinates,
  safeHttpsUrl,
  sortEvents,
  venueDirectionsHref,
  venueEmbedSrc,
} from '../utils/helpers';
import { InfoLine, LiveStatusBadge, PageBanner, ResilientImg, SectionHeader, ShareButton } from '../components/ui';

export function VenuesPage() {
  const { s, venues, officialContent, navigate, staff, openAdminPanel } = useApp();
  const [selectedId, setSelectedId] = useState<string>('__campus__');
  const [mapStatus, setMapStatus] = useState<'loading' | 'loaded' | 'fallback'>('loading');
  const [mapAttempt, setMapAttempt] = useState(0);

  const uniqueVenues = useMemo(() => {
    const seen = new Map<string, (typeof venues)[number]>();
    for (const v of venues) {
      if (!seen.has(v.id)) seen.set(v.id, v);
    }
    return Array.from(seen.values());
  }, [venues]);

  const selectedVenue =
    selectedId === '__campus__'
      ? null
      : uniqueVenues.find((v) => v.id === selectedId) || uniqueVenues[0] || null;
  const directionsUrl = venueDirectionsHref(selectedVenue);
  const embedSrc = venueEmbedSrc(selectedVenue);
  const travel = officialContent?.howToReach;
  const venueCountLabel = `${uniqueVenues.length} ${uniqueVenues.length === 1 ? 'venue' : 'venues'}`;

  useEffect(() => {
    setMapStatus('loading');
    const timer = window.setTimeout(() => {
      setMapStatus((prev) => (prev === 'loaded' ? prev : 'fallback'));
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [embedSrc, mapAttempt]);

  return (
    <div className="venues-page stack-lg">
      <PageBanner
        title={s.nav_venues}
        subtitle={s.venues_banner_sub}
        kicker={venueCountLabel}
        image="/images/img_bhu_hero_banner.webp"
        tone="teal"
        actions={
          staff && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
            <button
              type="button"
              className="btn btn-sm page-banner-btn"
              onClick={() => openAdminPanel({ tab: 'venues' })}
            >
              Edit Venues
            </button>
          ) : null
        }
      />

      <section className="stack-sm">
        <SectionHeader
          title={s.campus_map_title}
          subtitle={s.bhu_campus_label}
          icon={<Compass size={18} aria-hidden="true" />}
        />

        <div className="venue-map-legend" role="group" aria-label={s.select_venue_prompt}>
          <button
            type="button"
            className={!selectedVenue ? 'chip active' : 'chip'}
            aria-pressed={!selectedVenue}
            onClick={() => setSelectedId('__campus__')}
          >
            {s.bhu_campus_label}
          </button>
          {uniqueVenues.map((v) => (
            <button
              key={v.id}
              type="button"
              className={selectedVenue?.id === v.id ? 'chip active' : 'chip'}
              aria-pressed={selectedVenue?.id === v.id}
              onClick={() => setSelectedId(v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>

        <div className="map-embed-wrap">
          {mapStatus === 'loading' ? (
            <div className="map-loading-bar" role="status" aria-live="polite">
              <span>Loading interactive map…</span>
            </div>
          ) : null}
          <iframe
            key={`${embedSrc}-${mapAttempt}`}
            className="map-embed-frame map-embed-frame-lg"
            title={selectedVenue ? selectedVenue.name : s.campus_map_title}
            src={embedSrc}
            loading="eager"
            referrerPolicy="no-referrer-when-downgrade"
            onLoad={() => setMapStatus('loaded')}
            onError={() => setMapStatus('fallback')}
          />
          {mapStatus === 'fallback' ? (
            <div className="map-fallback-overlay" role="region" aria-label="Map unavailable">
              <div className="map-fallback-box">
                <MapPin size={22} aria-hidden="true" />
                <div className="font-bold">
                  {selectedVenue ? selectedVenue.name : s.bhu_campus_label}
                </div>
                <p className="m-0 text-sm muted-text">
                  The embedded map could not load in this browser view. Open it directly in Google Maps for full directions.
                </p>
                <div className="row-wrap">
                  {directionsUrl ? (
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      {s.open_in_google_maps}
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setMapAttempt((n) => n + 1)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Retry map
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {selectedVenue ? (
          <div className="venue-map-info stack-sm">
            <div className="venue-map-info-row row-between-wrap">
              <div className="stack-xs">
                <h3 className="m-0 font-display text-lg">{selectedVenue.name}</h3>
                <div className="row-wrap text-xs muted-text">
                  {hasValidCoordinates(selectedVenue.lat, selectedVenue.lng) ? (
                    <span>{formatCoords(selectedVenue.lat, selectedVenue.lng)}</span>
                  ) : (
                    <span>{s.missing_coordinates_note}</span>
                  )}
                </div>
              </div>
              <LiveStatusBadge status={selectedVenue.liveStatus || 'Open'} />
            </div>
            <div className="venue-map-actions row-wrap">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate(`/venues/${encodeURIComponent(selectedVenue.id)}`)}
              >
                {s.view_details}
              </button>
              {directionsUrl ? (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  <Navigation size={14} aria-hidden="true" />
                  {s.open_in_google_maps}
                </a>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="venue-map-info stack-sm">
            <div className="venue-map-info-row row-between-wrap">
              <h3 className="m-0 font-display text-lg">{s.bhu_campus_label}</h3>
            </div>
            {directionsUrl ? (
              <div className="venue-map-actions row-wrap">
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  <Navigation size={14} aria-hidden="true" />
                  {s.open_in_google_maps}
                </a>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="stack-sm">
        <SectionHeader
          title={s.all_venues_heading}
          count={String(uniqueVenues.length)}
          icon={<MapPin size={18} aria-hidden="true" />}
        />
        <div className="venue-cards-grid">
          {uniqueVenues.map((v) => {
            const photo = getVenuePhotoUrl(v.id);
            const href = venueDirectionsHref(v);
            return (
              <article
                key={v.id}
                className="venue-card fest-card-clickable"
                onClick={() => navigate(`/venues/${encodeURIComponent(v.id)}`)}
              >
                <div className="venue-photo-box venue-photo-hero">
                  <ResilientImg
                    src={photo || '/images/img_bhu_hero_banner.webp'}
                    alt={v.name}
                    width={800}
                    height={450}
                  />
                  <div className="venue-photo-overlay">
                    <div className="venue-overlay-status">
                      <LiveStatusBadge status={v.liveStatus || 'Open'} />
                    </div>
                    <h3 className="venue-overlay-title">{v.name}</h3>
                  </div>
                </div>
                <div className="venue-card-body stack-sm">
                  <div className="row-wrap" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/venues/${encodeURIComponent(v.id)}`)}
                    >
                      {s.view_details}
                    </button>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline btn-sm"
                      >
                        {s.open_in_google_maps}
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {travel?.options?.length ? (
        <section className="fest-card fest-card-pad stack-sm">
          <SectionHeader title={s.travel_routes_heading} subtitle={travel.mainEntry} />
          <div className="grid-2">
            {travel.options.map((opt) => (
              <div key={opt.from} className="fest-card fest-card-muted fest-card-pad stack-xs">
                <div className="font-bold">{opt.from}</div>
                <div className="text-sm muted-text">
                  {opt.distanceKm} km · {opt.via.join(' → ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function VenueDetailPage({ venueId }: { venueId: string }) {
  const { s, venues, events, officialContent, navigate } = useApp();
  const venue = venues.find((v) => v.id === venueId);

  if (!venue) {
    return (
      <div className="stack-md">
        <PageBanner
          title={s.nav_venues}
          subtitle={s.venues_banner_sub}
          image="/images/img_bhu_hero_banner.webp"
          tone="teal"
          showBack
          backFallback="/venues"
        />
        <div className="fest-card fest-card-pad empty-state">{s.empty_results}</div>
      </div>
    );
  }

  const photo = getVenuePhotoUrl(venue.id);
  const hostedEvents = sortEvents(
    events.flatMap((ev) => {
      const slots = [
        {
          day: ev.day,
          startTime: ev.startTime,
          venueId: ev.venueId,
          slotLabel: ev.slotLabel || '',
        },
        ...(ev.additionalSlots || []).map((slot) => ({
          day: slot.day,
          startTime: slot.startTime || ev.startTime,
          venueId: slot.venueId || ev.venueId,
          slotLabel: slot.label || '',
        })),
      ];
      return slots
        .filter((slot) => slot.venueId === venue.id)
        .map((slot, idx) => ({
          ...ev,
          slotKey: `${ev.id}-${idx}-${slot.day}-${slot.startTime}`,
          day: slot.day,
          startTime: slot.startTime,
          venueId: slot.venueId,
          slotLabel: slot.slotLabel,
        }));
    }),
  );
  const directionsUrl = venueDirectionsHref(venue);
  const howToReachText =
    venue.howToReach ||
    (venue.directions?.[0]?.steps?.length ? venue.directions[0].steps.join(' • ') : '');
  const travel = officialContent?.howToReach;

  const showCapacity = Boolean(venue.capacity && venue.capacity > 0);

  return (
    <div className="stack-md">
      <PageBanner
        title={venue.name}
        subtitle={
          showCapacity
            ? `${s.capacity_prefix} ${venue.capacity}`
            : s.nav_venues
        }
        kicker={venue.qrOnBrochure ? s.brochure_qr_badge : s.nav_venues}
        image={photo || '/images/img_bhu_hero_banner.webp'}
        tone="teal"
        showBack
        backFallback="/venues"
      />

      {photo ? (
        <div className="fest-card gallery-card-media">
          <ResilientImg src={photo} alt={venue.name} width={1000} height={560} loading="eager" />
        </div>
      ) : null}

      <section className="fest-card fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <h2 className="m-0 font-display text-lg">{venue.name}</h2>
          <LiveStatusBadge status={venue.liveStatus || 'Open'} />
        </div>
        {venue.description ? <p className="m-0 text-sm leading-relaxed prose-measure">{venue.description}</p> : null}
        {showCapacity ? <InfoLine label="Capacity" value={venue.capacity} /> : null}
        {venue.coordinatorName ? <InfoLine label={s.coordinator_heading} value={venue.coordinatorName} /> : null}
        {hasValidCoordinates(venue.lat, venue.lng) ? (
          <InfoLine label="Coordinates" value={formatCoords(venue.lat, venue.lng)} />
        ) : null}
        <div className="row-wrap">
          {safeHttpsUrl(directionsUrl) ? (
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              <Navigation size={15} aria-hidden="true" />
              {s.get_directions_google_maps}
            </a>
          ) : null}
          <ShareButton
            title={venue.name}
            text={`${venue.name} — Venue Directions (Kashi Yuva Mahotsav 2027, BHU Varanasi)`}
            path={`/venues/${encodeURIComponent(venue.id)}`}
          />
        </div>
      </section>

      {venue.facilities?.length ? (
        <section className="fest-card fest-card-pad stack-sm">
          <SectionHeader title={s.facilities_heading} />
          <div className="chip-row">
            {venue.facilities.map((fac) => (
              <span key={fac} className="pill pill-secondary">
                {fac}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title={s.program_schedule_heading} count={String(hostedEvents.length)} />
        {hostedEvents.length === 0 ? (
          <p className="m-0 text-sm muted-text">{s.empty_results}</p>
        ) : (
          <div className="stack-sm">
            {hostedEvents.map((ev) => {
              const dateLabel = ev.day > 0 ? formatEventDate(ev.day, 'en') : '';
              const dayPart =
                ev.day > 0
                  ? `${formatDay('en', ev.day)}${dateLabel ? ` (${dateLabel})` : ''}`
                  : '';
              const scheduleText = [dayPart, ev.startTime || s.to_be_announced, ev.slotLabel]
                .filter(Boolean)
                .join(' · ');
              return (
                <button
                  key={ev.slotKey}
                  type="button"
                  className="fest-card fest-card-clickable fest-card-pad stack-xs text-left w-full"
                  onClick={() => navigate(`/events/${encodeURIComponent(ev.id)}`)}
                >
                  <div className="font-bold">{ev.title}</div>
                  <div className="text-xs muted-text">{scheduleText}</div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <details className="accordion-item">
        <summary className="accordion-summary">
          <span>{s.how_to_reach_heading}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="accordion-body stack-sm">
          {howToReachText ? <p className="m-0 text-sm muted-text">{howToReachText}</p> : null}
          {venue.directions?.length ? (
            <div className="stack-sm">
              {venue.directions.map((d) => (
                <div key={d.from} className="fest-card fest-card-muted fest-card-pad stack-xs">
                  <div className="font-bold text-sm">{d.from}</div>
                  <div className="text-sm muted-text">{d.steps.join(' → ')}</div>
                </div>
              ))}
            </div>
          ) : travel?.options?.length ? (
            <div className="stack-sm">
              {travel.options.map((opt) => (
                <div key={opt.from} className="fest-card fest-card-muted fest-card-pad stack-xs">
                  <div className="font-bold text-sm">{opt.from}</div>
                  <div className="text-sm muted-text">
                    {opt.distanceKm} km · {opt.via.join(' → ')}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
