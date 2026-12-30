import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { resolveGalleryImage } from '../data/staticContent';
import { fetchDriveImages, getCachedDriveImages } from '../services/api';
import type { GalleryItem } from '../types';
import { combineApprovedGalleryItems, mapDriveImagesToGallery } from '../utils/gallery';
import { getDriveThumbnailUrl } from '../utils/helpers';
import { dedupePoll, isTabActiveAndOnline, serializeForCompare } from '../utils/polling';
import { LightboxModal, PageBanner, ResilientImg } from '../components/ui';

export function GalleryPage() {
  const { s, gallery, events, driveUrl, prefs, filters, setFilters, refreshGallery } = useApp();
  const isHi = prefs.lang === 'hi';
  const [driveItems, setDriveItems] = useState<GalleryItem[]>(() =>
    mapDriveImagesToGallery(getCachedDriveImages('gallery')),
  );
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const lastDriveHashRef = useRef('');

  const loadDrive = useCallback(
    (quiet = false, force = false) => {
      if (!driveUrl || !isTabActiveAndOnline()) {
        setDriveLoading(false);
        setDriveError('');
        return;
      }
      if (!quiet) {
        setDriveLoading(true);
        setDriveError('');
      }
      dedupePoll(
        `drive-gallery:${driveUrl}`,
        () => fetchDriveImages(driveUrl, 'gallery'),
        { minIntervalMs: 15_000, force },
      )
        .then((imgs) => {
          if (imgs) {
            const mapped = mapDriveImagesToGallery(imgs);
            const nextHash = serializeForCompare(mapped);
            if (!nextHash || lastDriveHashRef.current !== nextHash) {
              if (nextHash) lastDriveHashRef.current = nextHash;
              setDriveItems(mapped);
            }
          }
          if (!quiet) setDriveLoading(false);
        })
        .catch(() => {
          if (!quiet) {
            setDriveLoading(false);
            setDriveError(s.gallery_drive_error);
          }
        });
    },
    [driveUrl, s.gallery_drive_error],
  );

  useEffect(() => {
    if (isTabActiveAndOnline()) {
      void refreshGallery();
      if (driveUrl) loadDrive();
    }

    const triggerLiveRefresh = () => {
      if (isTabActiveAndOnline()) {
        void refreshGallery();
        if (driveUrl) loadDrive(true);
      }
    };

    const intervalId = window.setInterval(triggerLiveRefresh, 60_000);
    const onOnline = () => {
      if (document.visibilityState === 'visible') {
        void refreshGallery();
        if (driveUrl) loadDrive(true, true);
      }
    };
    const onVisibilityOrFocus = () => {
      if (isTabActiveAndOnline()) {
        void refreshGallery();
        if (driveUrl) loadDrive(true);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [driveUrl, loadDrive, refreshGallery]);

  const eventMap = useMemo(() => new Map(events.map((ev) => [ev.id, ev])), [events]);

  const approvedGallery = useMemo(
    () => gallery.filter((g) => g.status !== 'pending'),
    [gallery],
  );

  const dayPhotos = useMemo(() => {
    const combined = combineApprovedGalleryItems(approvedGallery, driveItems);
    return (
      filters.galleryDay === 0 ? combined : combined.filter((g) => g.day === filters.galleryDay)
    ).sort((a, b) => a.day - b.day || a.order - b.order);
  }, [approvedGallery, driveItems, filters.galleryDay]);

  const availableEvents = useMemo(() => {
    const ids = new Set<string>();
    for (const item of dayPhotos) {
      if (item.eventId) ids.add(item.eventId);
    }
    return Array.from(ids)
      .map((id) => ({ id, title: eventMap.get(id)?.title || id }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [dayPhotos, eventMap]);

  const effectiveEventId =
    filters.galleryEvent && availableEvents.some((ev) => ev.id === filters.galleryEvent)
      ? filters.galleryEvent
      : '';

  const filtered = useMemo(
    () =>
      effectiveEventId ? dayPhotos.filter((g) => g.eventId === effectiveEventId) : dayPhotos,
    [dayPhotos, effectiveEventId],
  );

  const lightboxItems = useMemo(
    () =>
      filtered.map((item) => {
        const fullSrc = resolveGalleryImage(item.imageKey);
        const dayLabel = formatDay(prefs.lang, item.day);
        const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
        return {
          badge: eventName ? `${dayLabel} · ${eventName}` : dayLabel,
          imgSrc: fullSrc,
          title: item.title,
          caption: item.caption,
        };
      }),
    [filtered, eventMap, prefs.lang],
  );

  const allEventsLabel = isHi ? 'सभी कार्यक्रम' : 'All events';
  const photoCountLabel =
    filtered.length === 1
      ? isHi
        ? '1 फ़ोटो'
        : '1 photograph'
      : isHi
        ? `${filtered.length} फ़ोटो`
        : `${filtered.length} photographs`;

  return (
    <div className="stack-md">
      <PageBanner
        title={s.gallery_title}
        subtitle={s.gallery_banner_sub}
        kicker={s.date_pill}
        image="/images/venues/venue_visual_arts.jpg"
        tone="teal"
      />

      {driveUrl && driveLoading ? (
        <p className="m-0 text-sm muted-text" aria-live="polite">
          {s.gallery_loading_more}
        </p>
      ) : driveUrl && driveError ? (
        <div className="inline-alert row-between-wrap" role="alert">
          <span className="text-sm flex-1">{driveError}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => loadDrive()}>
            {s.retry_button}
          </button>
        </div>
      ) : null}

      <div className="gallery-filter-bar stack-xs">
        <div className="chip-row" role="group" aria-label={s.all_days}>
          <button
            type="button"
            className={filters.galleryDay === 0 ? 'chip active' : 'chip'}
            aria-pressed={filters.galleryDay === 0}
            onClick={() => setFilters((f) => ({ ...f, galleryDay: 0, galleryEvent: '' }))}
          >
            {s.all_days}
          </button>
          {[1, 2, 3, 4, 5].map((day) => (
            <button
              key={day}
              type="button"
              className={filters.galleryDay === day ? 'chip active' : 'chip'}
              aria-pressed={filters.galleryDay === day}
              onClick={() => setFilters((f) => ({ ...f, galleryDay: day, galleryEvent: '' }))}
            >
              {formatDay(prefs.lang, day)}
            </button>
          ))}
        </div>

        {availableEvents.length > 0 ? (
          <div
            className="chip-row"
            role="group"
            aria-label={isHi ? 'कार्यक्रम के अनुसार फ़िल्टर करें' : 'Filter photos by event'}
          >
            <button
              type="button"
              className={effectiveEventId === '' ? 'chip active' : 'chip'}
              aria-pressed={effectiveEventId === ''}
              onClick={() => setFilters((f) => ({ ...f, galleryEvent: '' }))}
            >
              {allEventsLabel}
            </button>
            {availableEvents.map((ev) => (
              <button
                key={ev.id}
                type="button"
                className={effectiveEventId === ev.id ? 'chip active' : 'chip'}
                aria-pressed={effectiveEventId === ev.id}
                onClick={() => setFilters((f) => ({ ...f, galleryEvent: ev.id }))}
              >
                {ev.title}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.gallery_empty}</p>
        </div>
      ) : (
        <section className="stack-sm" aria-label={s.gallery_title}>
          <div className="gallery-editorial-meta">{photoCountLabel}</div>
          <div
            className={
              filtered.length <= 2
                ? 'gallery-editorial-masonry gallery-editorial-few'
                : 'gallery-editorial-masonry'
            }
          >
            {filtered.map((item, idx) => {
              const fullSrc = resolveGalleryImage(item.imageKey);
              const thumbSrc = getDriveThumbnailUrl(fullSrc, 800);
              const dayLabel = formatDay(prefs.lang, item.day);
              const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
              const show = () => setLightboxIndex(idx);
              const showCaption =
                item.caption && item.caption.trim().toLowerCase() !== item.title.trim().toLowerCase();
              const ratioClass = `gallery-ratio-${idx % 6}`;

              return (
                <article
                  key={item.id}
                  className={`gallery-editorial-card ${ratioClass}`}
                  role="button"
                  tabIndex={0}
                  onClick={show}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      show();
                    }
                  }}
                >
                  <div className="gallery-editorial-media">
                    <ResilientImg
                      src={thumbSrc}
                      alt={item.title}
                      width={800}
                      height={600}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                    />
                  </div>
                  <div className="gallery-editorial-caption">
                    <div className="gallery-editorial-kicker">
                      <span>{dayLabel}</span>
                      {eventName ? <span aria-hidden="true">·</span> : null}
                      {eventName ? <span className="gallery-editorial-event">{eventName}</span> : null}
                    </div>
                    <h2 className="gallery-editorial-title">{item.title}</h2>
                    {showCaption ? <p className="gallery-editorial-note">{item.caption}</p> : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {lightboxIndex !== null ? (
        <LightboxModal
          items={lightboxItems}
          activeIndex={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
    </div>
  );
}
