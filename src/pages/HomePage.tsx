import { useCallback, useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Building2,
  Calendar,
  Compass,
  Gavel,
  Images,
  Info,
  MapPin,
  Megaphone,
  Package,
  Phone,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BHU_EMERGENCY_GROUPS, OFFICIAL_MESSAGES } from '../data/staticContent';
import { fetchLivePerformances, isSupabaseConfigured } from '../services/api';
import type { PerformanceItem } from '../types';
import {
  safeMailtoHref,
  safeTelHref,
  youtubeLiveEmbedUrl,
  youtubeWatchUrl,
} from '../utils/helpers';
import { InstallCard, ResilientImg } from '../components/ui';

const BROCHURE_PATH = '/brochure/Kashi_Yuva_Mahotsav_2027_Brochure.pdf';
const FEST_START_MS = new Date('2027-01-06T00:00:00+05:30').getTime();

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

function getCountdownParts(nowMs: number): CountdownParts {
  const diff = FEST_START_MS - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    started: false,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function HomePage() {
  const {
    s,
    officialContent,
    events,
    venues,
    notices,
    prefs,
    navigate,
    isStandalone,
    youtubeLiveUrl,
    staff,
    openAdminPanel,
  } = useApp();

  const readSet = new Set(prefs.readNoticeIds);
  const unreadNotices = notices.filter((n) => !readSet.has(n.id)).length;
  const contacts = officialContent?.contacts || [];
  const fest = officialContent?.festival;
  const eventsCount = events.length;
  const venuesCount = venues.length;
  const savedCount = prefs.savedEventIds.length;

  const liveEmbedUrl = youtubeLiveEmbedUrl(youtubeLiveUrl);
  const liveWatchUrl = youtubeWatchUrl(youtubeLiveUrl);

  const [livePerformances, setLivePerformances] = useState<PerformanceItem[]>([]);
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdownParts(Date.now()));

  useEffect(() => {
    const tick = () => setCountdown(getCountdownParts(Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadLiveNow = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    try {
      const rows = await fetchLivePerformances();
      setLivePerformances(rows);
    } catch {
      // Keep last known live items on transient failures
    }
  }, []);

  useEffect(() => {
    loadLiveNow();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadLiveNow();
      }
    }, 20_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadLiveNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadLiveNow]);

  const eventMap = new Map(events.map((ev) => [ev.id, ev]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));

  // 12-colour Quick Access grid (Official Messages tile intentionally excluded per user preference; Messages section & /messages route remain)
  const quickAccessItems = [
    {
      path: '/events',
      Icon: Calendar,
      tone: 'rani',
      title: s.tile_events,
      sub: eventsCount > 0 ? `${eventsCount} ${s.events_count_suffix} · ${s.tile_events_sub}` : s.tile_events_sub,
    },
    {
      path: '/venues',
      Icon: Compass,
      tone: 'violet',
      title: s.tile_venues,
      sub: venuesCount > 0 ? `${venuesCount} · ${s.tile_venues_sub}` : s.tile_venues_sub,
    },
    {
      path: '/accommodation',
      Icon: Building2,
      tone: 'marigold',
      title: s.tile_accommodation,
      sub: s.tile_accommodation_sub,
    },
    {
      path: '/gallery',
      Icon: Images,
      tone: 'teal',
      title: s.tile_gallery,
      sub: s.tile_gallery_sub,
    },
    {
      path: '/lost-found',
      Icon: Package,
      tone: 'maroon',
      title: s.tile_lost_found,
      sub: s.tile_lost_found_sub,
    },
    {
      path: '/committee',
      Icon: Users,
      tone: 'indigo',
      title: s.tile_committee,
      sub: s.tile_committee_sub,
    },
    {
      path: '/rules-info',
      Icon: Gavel,
      tone: 'saffron',
      title: s.tile_rules_info,
      sub: s.tile_rules_info_sub,
    },
    {
      path: '/about',
      Icon: Info,
      tone: 'emerald',
      title: s.tile_about,
      sub: s.tile_about_sub,
    },
    {
      path: '/notices',
      Icon: Megaphone,
      tone: 'plum',
      title: s.tile_notices,
      sub: s.tile_notices_sub,
      badge: unreadNotices > 0 ? String(unreadNotices) : '',
    },
    {
      path: '/help',
      Icon: Shield,
      tone: 'maroon',
      title: s.tile_emergency,
      sub: s.tile_emergency_sub,
      emergency: true,
    },
    {
      path: '/settings',
      Icon: BookmarkCheck,
      tone: 'ganga',
      title: s.tile_schedule,
      sub: savedCount > 0 ? `${savedCount} · ${s.tile_schedule_sub}` : s.tile_schedule_sub,
    },
    {
      path: '/settings',
      Icon: Settings,
      tone: 'gold',
      title: s.tile_settings,
      sub: s.tile_settings_sub,
    },
  ];

  const showcaseItems = [
    {
      href: '/events',
      src: '/images/img_cultural_music_dance.webp',
      alt: 'Indian classical dancer, sitar, and tabla under warm stage lights',
      title: s.fest_showcase_music_title,
      sub: s.fest_showcase_music_sub,
    },
    {
      href: '/events',
      src: '/images/img_theatre_literary_arts.webp',
      alt: 'Theatre masks, painter palette, diya lamp, and literary manuscript under spotlights',
      title: s.fest_showcase_arts_title,
      sub: s.fest_showcase_arts_sub,
    },
    {
      href: '/venues',
      src: '/images/img_bhu_hero_banner.webp',
      alt: 'Banaras Hindu University gate decorated with marigold garlands at dusk',
      title: s.fest_showcase_campus_title,
      sub: s.fest_showcase_campus_sub,
    },
  ];

  const isHi = prefs.lang === 'hi';
  const countdownUnits = [
    { value: String(countdown.days), label: isHi ? 'दिन' : 'd' },
    { value: pad2(countdown.hours), label: isHi ? 'घंटे' : 'h' },
    { value: pad2(countdown.minutes), label: isHi ? 'मि' : 'm' },
    { value: pad2(countdown.seconds), label: isHi ? 'से' : 's' },
  ];

  const performingNowSection = (showQuietState: boolean) =>
    livePerformances.length > 0 ? (
      <section className="home-section perf-live-section stack-sm" aria-label={s.live_now_heading}>
        <div className="row-between-wrap">
          <h2 className="section-title row-center">
            <span className="perf-badge perf-badge-live">
              <span className="perf-live-dot" aria-hidden="true" />
              {s.live_now_heading}
            </span>
          </h2>
          <span className="text-xs muted-text">{s.live_refreshing_hint}</span>
        </div>
        <div className="perf-live-grid">
          {livePerformances.map((item) => {
            const ev = eventMap.get(item.eventId);
            const eventTitle = ev
              ? prefs.lang === 'hi' && ev.hindiName
                ? ev.hindiName
                : ev.title
              : item.eventId;
            const resolvedVenueId = item.venueId || ev?.venueId || '';
            const venueName = (resolvedVenueId && venueMap.get(resolvedVenueId)?.name) || s.live_venue_tba;
            const href = `/events/${encodeURIComponent(item.eventId)}`;
            return (
              <a
                key={item.id}
                href={href}
                className="perf-live-card"
                onClick={(e) => {
                  e.preventDefault();
                  navigate(href);
                }}
              >
                <div className="perf-live-event">{eventTitle}</div>
                <div className="perf-live-team">{item.universityName}</div>
                <div className="perf-live-venue">
                  <MapPin size={14} aria-hidden="true" />
                  <span>{venueName}</span>
                </div>
              </a>
            );
          })}
        </div>
      </section>
    ) : showQuietState ? (
      <section className="home-countdown-strip" aria-label={s.live_now_heading}>
        <span className="perf-badge perf-badge-live">
          <span className="perf-live-dot" aria-hidden="true" />
          {s.live_now_heading}
        </span>
        <span className="home-countdown-date">{s.fest_countdown_live}</span>
      </section>
    ) : null;

  return (
    <div className="home-layout">
      <h1 className="sr-only">{s.welcome_title}</h1>

      {/* Slim countdown to 6 January 2027, replaced by "Performing now" during the festival */}
      {countdown.started ? (
        performingNowSection(true)
      ) : (
        <section className="home-countdown-strip" aria-label={s.date_pill} role="timer" aria-live="off">
          <span className="home-countdown-date">{s.date_pill}</span>
          <div className="home-countdown-values">
            {countdownUnits.map((u) => (
              <span key={u.label} className="home-countdown-item">
                <strong className="home-countdown-num">{u.value}</strong>
                <span className="home-countdown-unit">{u.label}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* 0. YouTube Live Stream Banner — automatically appears when set by Super Admin */}
      {liveEmbedUrl ? (
        <section className="home-live-banner" aria-label={s.live_stream_title}>
          <div className="home-live-header">
            <div className="home-live-heading">
              <span className="home-live-badge">
                <span className="home-live-dot" aria-hidden="true" />
                {s.live_stream_badge}
              </span>
              <h2 className="home-live-title">{s.live_stream_title}</h2>
            </div>
            {liveWatchUrl ? (
              <a
                href={liveWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="home-live-link"
              >
                {s.live_stream_open_yt}
              </a>
            ) : null}
          </div>
          <div className="home-live-frame-wrap">
            <iframe
              src={liveEmbedUrl}
              className="home-live-iframe"
              title={s.live_stream_title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              loading="eager"
            />
          </div>
          <p className="home-live-hint">{s.live_stream_hint}</p>
        </section>
      ) : null}

      {/* 0b. Live "Performing now" section — shown before Jan 6 only when active */}
      {!countdown.started ? performingNowSection(false) : null}

      {/* 1. Quick Access grid — 12 festival-coloured tiles */}
      <section className="home-section stack-sm" aria-label={s.quick_access}>
        <div className="section-header">
          <h2 className="section-title">{s.quick_access}</h2>
        </div>
        <div className="quick-access-grid">
          {quickAccessItems.map((item) => {
            const Icon = item.Icon;
            return (
              <a
                key={`${item.path}-${item.title}`}
                href={item.path}
                className={
                  item.emergency
                    ? 'quick-tile quick-tile-emergency'
                    : `quick-tile quick-tone-${item.tone}`
                }
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
              >
                <div className="quick-tile-top">
                  <span className="quick-tile-icon" aria-hidden="true">
                    <Icon size={28} />
                  </span>
                  {item.badge ? <span className="quick-tile-badge">{item.badge}</span> : null}
                </div>
                <div className="quick-tile-body">
                  <span className="quick-tile-title">{item.title}</span>
                  <span className="quick-tile-sub">{item.sub}</span>
                </div>
              </a>
            );
          })}
          {staff && !staff.disabled ? (
            <button
              type="button"
              className="quick-tile quick-tone-indigo"
              onClick={openAdminPanel}
            >
              <div className="quick-tile-top">
                <span className="quick-tile-icon" aria-hidden="true">
                  <ShieldCheck size={28} />
                </span>
              </div>
              <div className="quick-tile-body">
                <span className="quick-tile-title">
                  {prefs.lang === 'hi' ? 'एडमिन पैनल' : 'Admin Panel'}
                </span>
                <span className="quick-tile-sub">
                  {staff.displayName || staff.userId}
                </span>
              </div>
            </button>
          ) : null}
        </div>
      </section>

      {/* 2. Festival Spirit Showcase */}
      <section className="home-section stack-sm" aria-label={s.fest_showcase_heading}>
        <div className="section-header">
          <h2 className="section-title">{s.fest_showcase_heading}</h2>
        </div>
        <div className="fest-showcase-grid">
          {showcaseItems.map((card) => (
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
                width={1200}
                height={900}
                loading="lazy"
                decoding="async"
              />
              <div className="fest-showcase-overlay">
                <span className="fest-showcase-title">{card.title}</span>
                <span className="fest-showcase-sub">{card.sub}</span>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* 3. Brochure + Install App side-by-side utility band */}
      <section
        className={
          !isStandalone ? 'home-section utility-strip' : 'home-section utility-strip utility-strip-single'
        }
      >
        <div className="utility-block stack-xs">
          <h2 className="utility-heading">{s.official_brochure_title}</h2>
          <p className="m-0 text-sm muted-text">{s.official_brochure_sub}</p>
          <div className="row-wrap mt-sm">
            <a
              href={BROCHURE_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              {s.view_brochure}
            </a>
            <a
              href={BROCHURE_PATH}
              download="Kashi_Yuva_Mahotsav_2027_Brochure.pdf"
              className="btn btn-outline btn-sm"
            >
              {s.download_brochure}
            </a>
          </div>
        </div>
        <InstallCard />
      </section>

      {/* 4. Official Messages — flat editorial rows */}
      <section className="home-section stack-sm">
        <div className="section-header">
          <h2 className="section-title">{s.messages_title}</h2>
          <a
            href="/messages"
            className="text-link text-sm"
            onClick={(e) => {
              e.preventDefault();
              navigate('/messages');
            }}
          >
            {s.all_messages_link}
          </a>
        </div>
        <div className="messages-grid">
          {OFFICIAL_MESSAGES.slice(0, 2).map((msg) => (
            <article
              key={msg.id}
              className="message-excerpt row-start"
              role="button"
              tabIndex={0}
              onClick={() => navigate('/messages')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('/messages');
                }
              }}
            >
              <ResilientImg
                src={msg.photo}
                alt={msg.name}
                className="dignitary-photo"
                width={72}
                height={88}
              />
              <div className="flex-1 stack-xs">
                <h3 className="card-subheading">{msg.name}</h3>
                <div className="text-xs muted-text font-semibold">{msg.designation}</div>
                <p className="m-0 text-sm muted-text">{`${msg.paragraphs[0].slice(0, 140)}…`}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Official Festival Contacts — hairline-divided rows */}
      {contacts.length > 0 ? (
        <section className="home-section stack-sm">
          <div className="section-header">
            <h2 className="section-title">{s.emergency_banner_title}</h2>
            <a
              href="/help"
              className="text-link text-sm"
              onClick={(e) => {
                e.preventDefault();
                navigate('/help');
              }}
            >
              {s.emergency_bhu_title}
            </a>
          </div>
          <div className="editorial-list">
            {contacts.map((c) => (
              <div key={`${c.name}-${c.role}`} className="editorial-row stack-xs">
                <div className="stack-xs">
                  <div className="font-bold">{c.name}</div>
                  <div className="text-sm muted-text">
                    {[c.role, c.phone || c.email].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {c.phone ? (
                  <div className="row-wrap">
                    <a href={safeTelHref(c.phone)} className="btn btn-danger btn-sm">
                      {s.call_now}
                    </a>
                  </div>
                ) : c.email ? (
                  <div className="row-wrap">
                    <a
                      href={safeMailtoHref(c.email, fest?.brandName || s.welcome_title)}
                      className="btn btn-outline btn-sm"
                    >
                      {s.email_now}
                    </a>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 6. TARGET extra: BHU Emergency Contacts on homepage */}
      <section className="home-section fest-card fest-card-alert fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <div className="row-center">
            <span className="alert-icon-circle">
              <ShieldAlert size={19} aria-hidden="true" />
            </span>
            <h2 className="m-0 font-display text-lg">{s.emergency_bhu_title}</h2>
          </div>
          <a
            href="/help"
            className="btn btn-outline btn-sm"
            onClick={(e) => {
              e.preventDefault();
              navigate('/help');
            }}
          >
            {s.nav_help}
          </a>
        </div>
        <div className="home-emergency-grid">
          {BHU_EMERGENCY_GROUPS.map((g) => (
            <div key={g.title} className="fest-card fest-card-pad stack-xs">
              <div className="font-bold text-sm">{g.title}</div>
              <div className="row-wrap">
                {g.phones.map((num) => (
                  <a key={num} href={safeTelHref(num)} className="btn btn-danger btn-sm">
                    <Phone size={14} aria-hidden="true" />
                    {num}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
