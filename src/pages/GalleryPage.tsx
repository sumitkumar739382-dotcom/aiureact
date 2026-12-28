import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { resolveGalleryImage } from '../data/staticContent';
import { fetchDriveImages, getCachedDriveImages } from '../services/api';
import type { GalleryItem } from '../types';
import { getDriveThumbnailUrl } from '../utils/helpers';
import { LightboxModal, PageBanner, ResilientImg } from '../components/ui';

export function GalleryPage() {
  const { s, gallery, events, driveUrl, prefs, filters, setFilters, refreshGallery } = useApp();
  const [driveItems, setDriveItems] = useState<GalleryItem[]>(() =>
    getCachedDriveImages('gallery').map((im, idx) => ({
      id: `gdrive_${im.fileId}`,
      title: im.caption || im.name || 'Festival Photo',
      caption: im.caption || im.name || '',
      day: Number(im.day || 1),
      imageKey: im.imageUrl,
      eventId: null,
      order: 1000 + idx,
    })),
  );
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const loadDrive = useCallback(
    (quiet = false) => {
      if (!driveUrl) {
        setDriveLoading(false);
        setDriveError('');
        return;
      }
      if (!quiet) {
        setDriveLoading(true);
        setDriveError('');
      }
      fetchDriveImages(driveUrl, 'gallery')
        .then((imgs) => {
          setDriveItems(
            imgs.map((im, idx) => ({
              id: `gdrive_${im.fileId}`,
              title: im.caption || im.name || 'Festival Photo',
              caption: im.caption || im.name || '',
              day: Number(im.day || 1),
              imageKey: im.imageUrl,
              eventId: null,
              order: 1000 + idx,
            })),
          );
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
    void refreshGallery();
    if (driveUrl) loadDrive();

    const triggerLiveRefresh = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void refreshGallery();
        if (driveUrl) loadDrive(true);
      }
    };

    const intervalId = window.setInterval(triggerLiveRefresh, 20_000);
    const onOnline = () => {
      void refreshGallery();
      if (driveUrl) loadDrive(true);
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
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
    const seen = new Set(approvedGallery.map((g) => resolveGalleryImage(g.imageKey) || g.imageKey));
    const combined = [
      ...approvedGallery,
      ...driveItems.filter((d) => !seen.has(resolveGalleryImage(d.imageKey) || d.imageKey)),
    ];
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

  return (
    <div className="stack-md">
      <PageBanner
        title={s.gallery_title}
        subtitle={s.gallery_banner_sub}
        kicker={s.date_pill}
        image="/images/img_cultural_music_dance.webp"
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

      <div className="stack-xs">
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

        <div className="chip-row" role="group" aria-label="Filter photos by event">
          <button
            type="button"
            className={effectiveEventId === '' ? 'chip active' : 'chip'}
            aria-pressed={effectiveEventId === ''}
            onClick={() => setFilters((f) => ({ ...f, galleryEvent: '' }))}
          >
            All events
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
      </div>

      {filtered.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.gallery_empty}</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filtered.map((item, idx) => {
            const fullSrc = resolveGalleryImage(item.imageKey);
            const thumbSrc = getDriveThumbnailUrl(fullSrc, 800);
            const dayLabel = formatDay(prefs.lang, item.day);
            const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
            const show = () => setLightboxIndex(idx);
            return (
              <article
                key={item.id}
                className="fest-card fest-card-clickable gallery-card"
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
                <div className="gallery-card-media">
                  <ResilientImg src={thumbSrc} alt={item.title} width={800} height={600} />
                  <span className="pill pill-saffron-solid gallery-day-badge">{dayLabel}</span>
                </div>
                <div className="fest-card-pad stack-xs">
                  {eventName ? (
                    <span className="text-xs font-semibold text-primary">{eventName}</span>
                  ) : null}
                  <h2 className="m-0 font-display text-base">{item.title}</h2>
                  {item.caption ? <p className="m-0 text-xs muted-text">{item.caption}</p> : null}
                </div>
              </article>
            );
          })}
        </div>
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
