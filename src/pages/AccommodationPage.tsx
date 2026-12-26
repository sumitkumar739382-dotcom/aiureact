import React from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HOSTELS } from '../data/staticContent';
import { safeHttpsUrl } from '../utils/helpers';
import { EditorialArtwork, PageTopBar } from '../components/ui';

export function AccommodationPage() {
  const { s } = useApp();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <PageTopBar title={s.accommodation_title} />
        <p className="m-0 pl-12 text-sm sm:text-base text-bhu-ink-muted max-w-3xl leading-relaxed">
          {s.accommodation_intro}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {HOSTELS.map((h, idx) => {
          const mapsHref = safeHttpsUrl(h.mapsUrl);
          return (
            <article
              key={h.id}
              className="bg-bhu-ivory border border-bhu-sand-border rounded overflow-hidden flex flex-col justify-between"
            >
              {h.imageUrl ? (
                <div className="aspect-[16/9] w-full overflow-hidden border-b border-bhu-sand-border bg-bhu-sand/40">
                  <img
                    src={h.imageUrl}
                    alt={h.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <EditorialArtwork
                  variant="hostel"
                  eyebrow={`BHU Hostel · ${String(idx + 1).padStart(2, '0')}`}
                  title={h.name}
                  aspect="aspect-[16/9]"
                  className="rounded-none border-0 border-b border-bhu-sand-border"
                />
              )}
              <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-bhu-maroon shrink-0 mt-1" />
                  <h2 className="font-display text-lg font-bold text-bhu-ink m-0 leading-snug">
                    {h.name}
                  </h2>
                </div>
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded bg-bhu-sand/70 hover:bg-bhu-sand text-bhu-maroon text-sm font-bold transition-colors"
                  >
                    <span>{s.open_in_google_maps}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <p className="m-0 text-xs text-bhu-ink-muted">{s.accommodation_note}</p>
    </div>
  );
}
