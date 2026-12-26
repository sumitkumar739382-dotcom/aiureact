import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GALLERY_LOCAL_PHOTOS } from '../data/staticContent';
import { formatDay } from '../i18n/strings';
import { safeHttpsUrl } from '../utils/helpers';
import { EditorialArtwork, Modal, PageTopBar } from '../components/ui';

function artworkVariantForKey(
  imageKey: string,
): 'music' | 'dance' | 'theatre' | 'campus' | 'finale' {
  const k = imageKey.toLowerCase();
  if (k.includes('music')) return 'music';
  if (k.includes('dance')) return 'dance';
  if (k.includes('theatre') || k.includes('drama') || k.includes('stage')) return 'theatre';
  if (k.includes('finale') || k.includes('award') || k.includes('closing')) return 'finale';
  return 'campus';
}

export function GalleryPage() {
  const { gallery, prefs, s } = useApp();
  const [dayFilter, setDayFilter] = useState<number>(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const items = useMemo(() => {
    return [...gallery]
      .filter((item) => (dayFilter === 0 ? true : item.day === dayFilter))
      .sort((a, b) => a.day - b.day || a.order - b.order);
  }, [gallery, dayFilter]);

  const activeItem = activeIndex !== null ? items[activeIndex] || null : null;

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % items.length));
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + items.length) % items.length));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, items.length]);

  return (
    <div className="flex flex-col gap-5">
      <PageTopBar title={s.gallery_title} />

      <div
        role="group"
        aria-label={s.events_filter_days}
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={dayFilter === 0}
          onClick={() => setDayFilter(0)}
          className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
            dayFilter === 0
              ? 'bg-bhu-maroon text-white border-bhu-maroon'
              : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
          }`}
        >
          {s.all_days}
        </button>
        {[1, 2, 3, 4, 5].map((d) => {
          const active = dayFilter === d;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={active}
              onClick={() => setDayFilter(active ? 0 : d)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded text-sm font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-bhu-maroon text-white border-bhu-maroon'
                  : 'bg-bhu-ivory text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
              }`}
            >
              {formatDay(prefs.lang, d)}
            </button>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.gallery_empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item, idx) => {
            const imgSrc = GALLERY_LOCAL_PHOTOS[item.imageKey] || safeHttpsUrl(item.imageKey);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="group text-left bg-bhu-ivory border border-bhu-sand-border rounded overflow-hidden hover:border-bhu-gold transition-colors cursor-pointer flex flex-col"
              >
                {imgSrc ? (
                  <div className="aspect-video w-full overflow-hidden bg-bhu-sand/40">
                    <img
                      src={imgSrc}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  </div>
                ) : (
                  <EditorialArtwork
                    variant={artworkVariantForKey(item.imageKey)}
                    eyebrow={formatDay(prefs.lang, item.day)}
                    title={item.title}
                    aspect="aspect-video"
                    className="rounded-none border-0 border-b border-bhu-sand-border"
                  />
                )}
                <div className="p-4 flex flex-col gap-1">
                  <span className="text-xs font-semibold text-bhu-maroon tabular-nums">
                    {formatDay(prefs.lang, item.day)}
                  </span>
                  <h2 className="font-display text-base font-bold text-bhu-ink m-0 leading-snug">
                    {item.title}
                  </h2>
                  {item.caption && (
                    <p className="m-0 text-xs sm:text-sm text-bhu-ink-muted line-clamp-2">
                      {item.caption}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(activeItem)}
        onClose={() => setActiveIndex(null)}
        title={activeItem?.title || s.gallery_title}
        wide
      >
        {activeItem && (
          <div className="flex flex-col gap-4">
            {(() => {
              const modalSrc =
                GALLERY_LOCAL_PHOTOS[activeItem.imageKey] || safeHttpsUrl(activeItem.imageKey);
              return modalSrc ? (
                <img
                  src={modalSrc}
                  alt={activeItem.title}
                  className="w-full max-h-[60vh] object-contain rounded bg-black/5"
                />
              ) : (
                <EditorialArtwork
                  variant={artworkVariantForKey(activeItem.imageKey)}
                  eyebrow={formatDay(prefs.lang, activeItem.day)}
                  title={activeItem.title}
                  aspect="aspect-video"
                />
              );
            })()}
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold text-bhu-maroon tabular-nums">
                {formatDay(prefs.lang, activeItem.day)}
              </span>
              {activeItem.caption && (
                <p className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">
                  {activeItem.caption}
                </p>
              )}
            </div>
            {items.length > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-bhu-sand-border">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev === null ? null : (prev - 1 + items.length) % items.length,
                    )
                  }
                  className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded bg-bhu-sand/70 hover:bg-bhu-sand text-sm font-bold text-bhu-ink cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>
                <span className="text-xs font-semibold text-bhu-ink-muted tabular-nums">
                  {(activeIndex ?? 0) + 1} / {items.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev === null ? null : (prev + 1) % items.length))
                  }
                  className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded bg-bhu-sand/70 hover:bg-bhu-sand text-sm font-bold text-bhu-ink cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
