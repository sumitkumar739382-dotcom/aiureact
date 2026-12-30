import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { resolveGalleryImage } from '../data/staticContent';
import { fetchDriveImages, getCachedDriveImages } from '../services/api';
import type { GalleryItem } from '../types';
import { mapDriveImagesToGallery, selectFestivalSpiritPhotos } from '../utils/gallery';
import { getDriveThumbnailUrl } from '../utils/helpers';
import { dedupePoll, isTabActiveAndOnline, serializeForCompare } from '../utils/polling';
import { LightboxModal, ResilientImg, type LightboxItem } from './ui';

const MAX_SPIRIT_PHOTOS = 18;
const MIN_MARQUEE_ITEMS = 3;

export function FestivalSpiritCarousel() {
  const { s, gallery, events, driveUrl, prefs, navigate, refreshGallery } = useApp();
  const isHi = prefs.lang === 'hi';

  const [driveItems, setDriveItems] = useState<GalleryItem[]>(() =>
    mapDriveImagesToGallery(getCachedDriveImages('gallery')),
  );
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const lastDriveHashRef = useRef('');

  const loadDrive = useCallback(
    (quiet = false, force = false) => {
      if (!driveUrl || !isTabActiveAndOnline()) {
        setDriveLoading(false);
        setDriveError(false);
        return;
      }
      if (!quiet) {
        setDriveLoading(true);
        setDriveError(false);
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
          setDriveError(false);
          if (!quiet) setDriveLoading(false);
        })
        .catch(() => {
          if (!quiet) {
            setDriveLoading(false);
            setDriveError(true);
          }
        });
    },
    [driveUrl],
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

  const spiritPhotos = useMemo(
    () => selectFestivalSpiritPhotos(gallery, driveItems, MAX_SPIRIT_PHOTOS),
    [gallery, driveItems],
  );

  const featuredLabel = isHi ? 'प्रमुख' : 'Featured';

  const lightboxItems = useMemo<LightboxItem[]>(
    () =>
      spiritPhotos.map((item) => {
        const fullSrc = resolveGalleryImage(item.imageKey);
        const dayLabel = formatDay(prefs.lang, item.day);
        const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
        const baseBadge = eventName ? `${dayLabel} · ${eventName}` : dayLabel;
        return {
          badge: item.featured ? `${featuredLabel} · ${baseBadge}` : baseBadge,
          imgSrc: fullSrc,
          title: item.title,
          caption: item.caption || item.title,
        };
      }),
    [spiritPhotos, eventMap, prefs.lang, featuredLabel],
  );

  // Authentic BHU campus & venue highlights shown only when no gallery photos have been uploaded yet
  const campusHighlights = useMemo(
    () => [
      {
        href: '/events',
        src: '/images/venues/venue_onkar_nath.jpg',
        alt: isHi ? 'पंडित ओंकार नाथ ठाकुर सभागार, बीएचयू' : 'Pt. Onkar Nath Thakur Auditorium, BHU',
        title: s.fest_showcase_music_title,
        sub: s.fest_showcase_music_sub,
      },
      {
        href: '/events',
        src: '/images/venues/venue_visual_arts.jpg',
        alt: isHi ? 'दृश्य कला संकाय, बीएचयू' : 'Faculty of Visual Arts, BHU',
        title: s.fest_showcase_arts_title,
        sub: s.fest_showcase_arts_sub,
      },
      {
        href: '/venues',
        src: '/images/venues/venue_swatantrata_bhawan.jpg',
        alt: isHi ? 'स्वतंत्रता भवन, बीएचयू' : 'Swatantrata Bhawan, BHU',
        title: s.fest_showcase_campus_title,
        sub: s.fest_showcase_campus_sub,
      },
    ],
    [isHi, s.fest_showcase_arts_sub, s.fest_showcase_arts_title, s.fest_showcase_campus_sub, s.fest_showcase_campus_title, s.fest_showcase_music_sub, s.fest_showcase_music_title],
  );

  const canAutoScroll = spiritPhotos.length >= MIN_MARQUEE_ITEMS;
  const isInitialLoading = driveLoading && spiritPhotos.length === 0;
  const pauseLabel = isPaused
    ? isHi
      ? 'स्क्रॉल चलाएं'
      : 'Play gallery scroll'
    : isHi
      ? 'स्क्रॉल रोकें'
      : 'Pause gallery scroll';

  const renderPhotoCard = (item: GalleryItem, idx: number, isClone: boolean) => {
    const fullSrc = resolveGalleryImage(item.imageKey);
    const thumbSrc = getDriveThumbnailUrl(fullSrc, 800);
    const dayLabel = formatDay(prefs.lang, item.day);
    const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
    const displayCaption = item.caption || item.title;

    return (
      <button
        key={isClone ? `clone-${item.id}` : item.id}
        type="button"
        className="spirit-slide-card"
        tabIndex={isClone ? -1 : 0}
        aria-hidden={isClone ? 'true' : undefined}
        aria-label={
          isClone
            ? undefined
            : item.featured
              ? `${featuredLabel} — ${item.title} (${dayLabel})`
              : `${item.title} (${dayLabel})`
        }
        onClick={() => setLightboxIndex(idx)}
      >
        <div className="spirit-slide-media">
          {item.featured ? (
            <span className="spirit-featured-badge">{featuredLabel}</span>
          ) : null}
          <ResilientImg
            src={thumbSrc}
            alt={isClone ? '' : item.title}
            className="spirit-slide-img"
            width={640}
            height={480}
            loading={!isClone && idx < 4 ? 'eager' : 'lazy'}
          />
          <div className="spirit-slide-overlay">
            <span className="spirit-slide-kicker">
              {eventName ? `${dayLabel} · ${eventName}` : dayLabel}
            </span>
            <span className="spirit-slide-title">{displayCaption}</span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <section className="home-section stack-sm" aria-label={s.fest_showcase_heading}>
      <div className="section-header">
        <div className="stack-xs">
          <h2 className="section-title">{s.fest_showcase_heading}</h2>
          {spiritPhotos.length > 0 ? (
            <p className="m-0 text-xs muted-text">
              {isHi
                ? 'उत्सव गैलरी से ताज़ा झलकियाँ — पूर्ण दृश्य के लिए किसी भी फ़ोटो पर टैप करें।'
                : 'Live moments from the Festival Gallery — tap any photograph to view fullscreen.'}
            </p>
          ) : null}
        </div>
        <div className="row-center spirit-header-actions">
          {canAutoScroll ? (
            <button
              type="button"
              className="spirit-toggle-btn"
              onClick={() => setIsPaused((p) => !p)}
              aria-pressed={isPaused}
              aria-label={pauseLabel}
              title={pauseLabel}
            >
              {isPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              <span className="spirit-toggle-text">
                {isPaused ? (isHi ? 'चलाएं' : 'Play') : isHi ? 'रोकें' : 'Pause'}
              </span>
            </button>
          ) : null}
          <a
            href="/gallery"
            className="text-link text-sm"
            onClick={(e) => {
              e.preventDefault();
              navigate('/gallery');
            }}
          >
            {s.nav_gallery}
          </a>
        </div>
      </div>

      {isInitialLoading ? (
        <div className="spirit-skeleton-row" aria-live="polite" aria-label={s.gallery_loading_more}>
          {[0, 1, 2].map((key) => (
            <div key={key} className="spirit-skeleton-card" />
          ))}
        </div>
      ) : spiritPhotos.length > 0 ? (
        <div
          className={
            canAutoScroll
              ? isPaused
                ? 'spirit-carousel spirit-carousel-marquee spirit-carousel-paused'
                : 'spirit-carousel spirit-carousel-marquee'
              : 'spirit-carousel spirit-carousel-static'
          }
          role="region"
          aria-roledescription="carousel"
          aria-label={s.fest_showcase_heading}
        >
          <div className="spirit-marquee-track">
            <div className="spirit-marquee-group">
              {spiritPhotos.map((item, idx) => renderPhotoCard(item, idx, false))}
            </div>
            {canAutoScroll ? (
              <div className="spirit-marquee-group spirit-marquee-clone" aria-hidden="true">
                {spiritPhotos.map((item, idx) => renderPhotoCard(item, idx, true))}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="stack-xs">
          <div className="fest-showcase-grid">
            {campusHighlights.map((card) => (
              <a
                key={card.title}
                href={card.href}
                className="fest-showcase-card"
                onClick={(e) => {
                  e.preventDefault();
                  navigate(card.href);
                }}
              >
                <img
                  src={card.src}
                  alt={card.alt}
                  className="fest-showcase-img"
                  width={1024}
                  height={512}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
                <div className="fest-showcase-overlay">
                  <span className="fest-showcase-title">{card.title}</span>
                  <span className="fest-showcase-sub">{card.sub}</span>
                </div>
              </a>
            ))}
          </div>
          {driveError ? (
            <p className="m-0 text-xs muted-text">
              {isHi
                ? 'गैलरी की नई फ़ोटो अभी लोड नहीं हो सकीं। कृपया बाद में पुनः प्रयास करें।'
                : 'Latest gallery photos could not be loaded right now. Showing BHU campus highlights.'}
            </p>
          ) : null}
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
    </section>
  );
}
