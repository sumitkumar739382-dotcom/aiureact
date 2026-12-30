import React, { useEffect, useState } from 'react';
import { Clock, MapPin } from 'lucide-react';
import { getVenuePhotoUrl } from '../data/staticContent';
import { formatCategory } from '../i18n/strings';
import type { FestivalEvent } from '../types';
import { categorySlug } from '../utils/helpers';
import { CategoryIcon } from './ui';

const FALLBACK_VENUE_PHOTO = '/images/img_bhu_hero_banner.webp';

export interface TicketEventCardProps {
  event: Pick<FestivalEvent, 'id' | 'title' | 'category' | 'day' | 'startTime' | 'venueId'>;
  venueName: string;
  href: string;
  onNavigate: (href: string) => void;
  actionButton?: React.ReactNode;
  isLiveNow?: boolean;
  slotLabel?: string;
  durationText?: string;
  showViewDetails?: boolean;
  viewDetailsLabel?: string;
}

export function TicketEventCard({
  event,
  venueName,
  href,
  onNavigate,
  actionButton,
  isLiveNow = false,
  slotLabel = '',
  durationText = '',
  showViewDetails = false,
  viewDetailsLabel = 'View details →',
}: TicketEventCardProps) {
  const venuePhoto = getVenuePhotoUrl(event.venueId) || FALLBACK_VENUE_PHOTO;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [venuePhoto]);

  const imgSrc = imgFailed ? FALLBACK_VENUE_PHOTO : venuePhoto;
  const catSlug = categorySlug(event.category) || 'miscellaneous';
  const catLabel = formatCategory('en', event.category);
  const hasFestivalDay = Number.isInteger(event.day) && event.day >= 1 && event.day <= 5;
  const festivalDateNum = hasFestivalDay ? event.day + 5 : null;
  const timeLabel = String(event.startTime || '').trim() || 'TBA';

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <article className={`ticket-card cat-tone-${catSlug}`}>
      <a
        href={href}
        className="ticket-stub"
        tabIndex={-1}
        aria-hidden="true"
        onClick={handleLinkClick}
      >
        <div className="ticket-photo-wrap">
          <img
            src={imgSrc}
            alt=""
            className="ticket-photo"
            width={96}
            height={96}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (imgSrc !== FALLBACK_VENUE_PHOTO) {
                setImgFailed(true);
              }
            }}
          />
        </div>
      </a>

      <div className="ticket-perf" aria-hidden="true" />

      <div className="ticket-body">
        <div className="ticket-body-top">
          <span className="ticket-cat-kicker">
            <CategoryIcon category={event.category} size={13} />
            <span>{catLabel}</span>
          </span>
          {isLiveNow ? (
            <span className="event-live-badge">
              <span className="event-live-dot" aria-hidden="true" />
              Live now
            </span>
          ) : null}
          {actionButton ? <div className="ticket-action">{actionButton}</div> : null}
        </div>

        <a href={href} className="ticket-link" onClick={handleLinkClick}>
          <h4 className="ticket-title">{event.title}</h4>
          {slotLabel ? <div className="ticket-slot-label">{slotLabel}</div> : null}
          <div className="ticket-meta">
            <span className="ticket-meta-item">
              <Clock size={13} aria-hidden="true" />
              <span>{durationText ? `${timeLabel} · ${durationText}` : timeLabel}</span>
            </span>
            <span className="ticket-meta-item">
              <MapPin size={13} aria-hidden="true" />
              <span>{venueName}</span>
            </span>
          </div>
          {showViewDetails ? <span className="ticket-cta">{viewDetailsLabel}</span> : null}
        </a>
      </div>

      <div className="ticket-perf ticket-perf-date" aria-hidden="true" />

      <a
        href={href}
        className="ticket-date"
        tabIndex={-1}
        aria-label={hasFestivalDay ? `${festivalDateNum} January 2027` : 'Date to be announced'}
        onClick={handleLinkClick}
      >
        {hasFestivalDay ? (
          <>
            <span className="ticket-date-month">Jan</span>
            <span className="ticket-date-num">{festivalDateNum}</span>
            <span className="ticket-date-year">2027</span>
          </>
        ) : (
          <span className="ticket-date-tba">TBA</span>
        )}
      </a>
    </article>
  );
}
