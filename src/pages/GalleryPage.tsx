import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { resolveGalleryImage } from '../data/staticContent';
import { isSupabaseConfigured } from '../services/api';
import { getDriveThumbnailUrl } from '../utils/helpers';
import { isTabActiveAndOnline } from '../utils/polling';
import { LightboxModal, PageBanner, ResilientImg } from '../components/ui';

const GALLERY_PAGE_SIZE = 24;

export function GalleryPage() {
  const { s, gallery, events, prefs, filters, setFilters, refreshGallery } = useApp();
  const isHi = prefs.lang === 'hi';
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const [visibleCount, setVisibleCount] = useState(GALLERY_PAGE_SIZE);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const loadSupabaseGallery = useCallback(
    (quiet = false, force = false) => {
      if (!isSupabaseConfigured() || !isTabActiveAndOnline()) {
        setGalleryLoading(false);
        setGalleryError('');
        return;
      }
      if (!quiet) {
        setGalleryLoading(true);
        setGalleryError('');
      }
      refreshGallery(force, !quiet)
        .then(() => {
          if (!quiet) setGalleryLoading(false);
        })
        .catch(() => {
          if (!quiet) {
            setGalleryLoading(false);
            setGalleryError(
              isHi
                ? 'गैलरी फ़ोटो लोड नहीं हो सके। कृपया पुनः प्रयास करें।'
                : 'Could not load gallery photos. Please try again.',
            );
          }
        });
    },
    [isHi, refreshGallery],
  );

  useEffect(() => {
    if (isTabActiveAndOnline()) {
      loadSupabaseGallery();
    }

    const triggerLiveRefresh = () => {
      if (isTabActiveAndOnline()) {
        loadSupabaseGallery(true);
      }
    };

    const intervalId = window.setInterval(triggerLiveRefresh, 60_000);
    const onOnline = () => {
      if (document.visibilityState === 'visible') {
        loadSupabaseGallery(true, true);
      }
    };
    const onVisibilityOrFocus = () => {
      if (isTabActiveAndOnline()) {
        loadSupabaseGallery(true);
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
  }, [loadSupabaseGallery]);

  const eventMap = useMemo(() => new Map(events.map((ev) => [ev.id, ev])), [events]);

  const approvedGallery = useMemo(
    () => gallery.filter((g) => g.status !== 'pending'),
    [gallery],
  );

  const dayPhotos = useMemo(() => {
    return (
      filters.galleryDay === 0
        ? approvedGallery
        : approvedGallery.filter((g) => g.day === filters.galleryDay)
    ).sort((a, b) => a.day - b.day || a.order - b.order);
  }, [approvedGallery, filters.galleryDay]);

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

  useEffect(() => {
    setVisibleCount(GALLERY_PAGE_SIZE);
  }, [filters.galleryDay, effectiveEventId]);

  const visiblePhotos = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );
  const hasMorePhotos = visibleCount < filtered.length;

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

      {galleryLoading && approvedGallery.length === 0 ? (
        <p className="m-0 text-sm muted-text" aria-live="polite">
          {s.gallery_loading_more}
        </p>
      ) : galleryError && approvedGallery.length === 0 ? (
        <div className="inline-alert row-between-wrap" role="alert">
          <span className="text-sm flex-1">{galleryError}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadSupabaseGallery(false, true)}
          >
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
              visiblePhotos.length <= 2
                ? 'gallery-editorial-masonry gallery-editorial-few'
                : 'gallery-editorial-masonry'
            }
          >
            {visiblePhotos.map((item, idx) => {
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
          {hasMorePhotos ? (
            <div className="row-center">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setVisibleCount((c) => c + GALLERY_PAGE_SIZE)}
              >
                {isHi
                  ? `और लोड करें (${filtered.length - visiblePhotos.length})`
                  : `Load more (${filtered.length - visiblePhotos.length} remaining)`}
              </button>
            </div>
          ) : null}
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
