import { Navigation } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HOSTELS } from '../data/staticContent';
import { safeHttpsUrl } from '../utils/helpers';
import { PageBanner, ResilientImg, SectionHeader } from '../components/ui';

export function AccommodationPage() {
  const { s } = useApp();

  return (
    <div className="stack-md">
      <PageBanner
        title={s.accommodation_title}
        subtitle={s.accommodation_banner_sub}
        kicker={`${HOSTELS.length} · BHU`}
        image="/images/img_bhu_hero_banner.webp"
        tone="marigold"
      />
      <SectionHeader title={s.accommodation_subtitle} count={String(HOSTELS.length)} />

      <div className="fest-card fest-card-secondary fest-card-pad stack-xs prose-measure">
        <p className="m-0 text-sm">{s.accommodation_intro}</p>
        <p className="m-0 text-xs muted-text">{s.accommodation_note}</p>
      </div>

      <div className="grid-2">
        {HOSTELS.map((h, idx) => {
          const mapsUrl = safeHttpsUrl(h.mapsUrl);
          return (
            <article key={h.id} className="fest-card fest-card-pad stack-sm">
              <div className="gallery-card-media">
                <ResilientImg
                  src={h.imageUrl}
                  alt={h.name}
                  width={800}
                  height={450}
                  fallbackText={s.hostel_photo_pending}
                />
              </div>
              <div className="stack-xs">
                <h2 className="m-0 font-display text-base">{`${idx + 1}. ${h.name}`}</h2>
                <div className="text-xs muted-text">Banaras Hindu University, Varanasi</div>
              </div>
              {mapsUrl ? (
                <div>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <Navigation size={15} aria-hidden="true" />
                    {s.open_in_google_maps}
                  </a>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
