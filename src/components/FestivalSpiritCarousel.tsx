import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { resolveGalleryImage } from '../data/staticContent';
import { isSupabaseConfigured } from '../services/api';
import type { GalleryItem } from '../types';
import { selectFestivalSpiritPhotos } from '../utils/gallery';
import { getDriveThumbnailUrl } from '../utils/helpers';
import { isTabActiveAndOnline } from '../utils/polling';
import { LightboxModal, ResilientImg, type LightboxItem } from './ui';

const MAX_SPIRIT_PHOTOS = 18;
const MIN_MARQUEE_ITEMS = 5;
const AUTO_SCROLL_PX_PER_SEC = 42;
const RESUME_DELAY_MS = 1600;

export function FestivalSpiritCarousel() {
  const { s, gallery, events, navigate, refreshGallery } = useApp();

  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const firstGroupRef = useRef<HTMLDivElement | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const loadSupabaseGallery = useCallback(
    (quiet = false, force = false) => {
      if (!isSupabaseConfigured() || !isTabActiveAndOnline()) {
        setGalleryLoading(false);
        setGalleryError(false);
        return;
      }
      if (!quiet) {
        setGalleryLoading(true);
        setGalleryError(false);
      }
      refreshGallery(force, !quiet)
        .then(() => {
          setGalleryError(false);
          if (!quiet) setGalleryLoading(false);
        })
        .catch(() => {
          if (!quiet) {
            setGalleryLoading(false);
            setGalleryError(true);
          }
        });
    },
    [refreshGallery],
  );

  useEffect(() => {
    if (isTabActiveAndOnline()) {
      loadSupabaseGallery();
    }
  }, [loadSupabaseGallery]);

  const eventMap = useMemo(() => new Map(events.map((ev) => [ev.id, ev])), [events]);

  const spiritPhotos = useMemo(
    () => selectFestivalSpiritPhotos(gallery, [], MAX_SPIRIT_PHOTOS),
    [gallery],
  );

  const featuredLabel = 'Featured';

  const lightboxItems = useMemo<LightboxItem[]>(
    () =>
      spiritPhotos.map((item) => {
        const fullSrc = resolveGalleryImage(item.imageKey);
        const dayLabel = formatDay('en', item.day);
        const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
        const baseBadge = eventName ? `${dayLabel} · ${eventName}` : dayLabel;
        return {
          badge: item.featured ? `${featuredLabel} · ${baseBadge}` : baseBadge,
          imgSrc: fullSrc,
          title: item.title,
          caption: item.caption || item.title,
        };
      }),
    [spiritPhotos, eventMap, featuredLabel],
  );

  // Authentic BHU campus & venue highlights shown only when no gallery photos have been uploaded yet
  const campusHighlights = useMemo(
    () => [
      {
        href: '/events',
        src: '/images/img_cultural_music_dance.webp',
        alt: 'Pt. Omkar Nath Thakur Auditorium, BHU',
        title: s.fest_showcase_music_title,
        sub: s.fest_showcase_music_sub,
      },
      {
        href: '/events',
        src: '/images/img_theatre_literary_arts.webp',
        alt: 'LT-1, Faculty of Visual Arts, BHU',
        title: s.fest_showcase_arts_title,
        sub: s.fest_showcase_arts_sub,
      },
      {
        href: '/venues',
        src: '/images/img_bhu_hero_banner.webp',
        alt: 'Swatantrata Bhawan, BHU',
        title: s.fest_showcase_campus_title,
        sub: s.fest_showcase_campus_sub,
      },
    ],
    [s.fest_showcase_arts_sub, s.fest_showcase_arts_title, s.fest_showcase_campus_sub, s.fest_showcase_campus_title, s.fest_showcase_music_sub, s.fest_showcase_music_title],
  );

  const canAutoScroll = spiritPhotos.length >= MIN_MARQUEE_ITEMS;
  const isInitialLoading = galleryLoading && spiritPhotos.length === 0;

  const scheduleResume = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setIsInteracting(false);
      resumeTimerRef.current = null;
    }, RESUME_DELAY_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!canAutoScroll || isPaused || isHovered || isInteracting || lightboxIndex !== null) {
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const el = carouselRef.current;
    const firstGroup = firstGroupRef.current;
    if (!el || !firstGroup) return;

    let rafId = 0;
    let lastTs = performance.now();
    let carry = 0;

    const step = (ts: number) => {
      const dt = Math.min(64, Math.max(0, ts - lastTs));
      lastTs = ts;
      const loopSpan = firstGroup.offsetWidth + 14;
      if (loopSpan > 0 && el.scrollWidth > el.clientWidth) {
        carry += (AUTO_SCROLL_PX_PER_SEC * dt) / 1000;
        const delta = Math.floor(carry);
        if (delta >= 1) {
          carry -= delta;
          el.scrollLeft += delta;
          if (el.scrollLeft >= loopSpan) {
            el.scrollLeft -= loopSpan;
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [canAutoScroll, isPaused, isHovered, isInteracting, lightboxIndex]);

  const handleManualScroll = useCallback(() => {
    if (!canAutoScroll) return;
    const el = carouselRef.current;
    const firstGroup = firstGroupRef.current;
    if (!el || !firstGroup) return;
    const loopSpan = firstGroup.offsetWidth + 14;
    if (loopSpan <= 0) return;
    if (el.scrollLeft >= loopSpan * 1.5) {
      el.scrollLeft -= loopSpan;
    }
  }, [canAutoScroll]);

  const renderPhotoCard = (item: GalleryItem, idx: number, isClone = false) => {
    const fullSrc = resolveGalleryImage(item.imageKey);
    const thumbSrc = getDriveThumbnailUrl(fullSrc, 800);
    const dayLabel = formatDay('en', item.day);
    const eventName = item.eventId ? eventMap.get(item.eventId)?.title || '' : '';
    const displayCaption = item.caption || item.title;

    return (
      <button
        key={isClone ? `${item.id}-clone` : item.id}
        type="button"
        className="spirit-slide-card"
        tabIndex={isClone ? -1 : undefined}
        aria-hidden={isClone ? true : undefined}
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
            alt={item.title}
            className="spirit-slide-img"
            width={640}
            height={480}
            loading={idx < 4 ? 'eager' : 'lazy'}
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
              Live moments from the Festival Gallery — tap any photograph to view fullscreen.
            </p>
          ) : null}
        </div>
        <div className="row-center spirit-header-actions">
          {canAutoScroll ? (
            <button
              type="button"
              className="spirit-toggle-btn"
              aria-pressed={isPaused}
              aria-label={isPaused ? 'Play carousel' : 'Pause carousel'}
              onClick={() => setIsPaused((prev) => !prev)}
            >
              {isPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              <span className="spirit-toggle-text">{isPaused ? 'Play' : 'Pause'}</span>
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
          ref={carouselRef}
          className={
            canAutoScroll
              ? `spirit-carousel spirit-carousel-marquee${isPaused ? ' spirit-carousel-paused' : ''}`
              : 'spirit-carousel spirit-carousel-scroll'
          }
          role="region"
          aria-label={s.fest_showcase_heading}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onTouchStart={() => {
            if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
            setIsInteracting(true);
          }}
          onTouchEnd={scheduleResume}
          onTouchCancel={scheduleResume}
          onPointerDown={() => {
            if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
            setIsInteracting(true);
          }}
          onPointerUp={scheduleResume}
          onFocus={() => setIsHovered(true)}
          onBlur={() => setIsHovered(false)}
          onScroll={handleManualScroll}
        >
          <div className="spirit-marquee-track">
            <div ref={firstGroupRef} className="spirit-marquee-group">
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
          {galleryError ? (
            <p className="m-0 text-xs muted-text">
              Latest gallery photos could not be loaded right now. Showing BHU campus highlights.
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
