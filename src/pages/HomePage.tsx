import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Building2,
  Calendar,
  ChevronRight,
  Compass,
  Copy,
  Gavel,
  GraduationCap,
  Images,
  Info,
  MapPin,
  Package,
  Phone,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OFFICIAL_MESSAGES } from '../data/staticContent';
import { PARTICIPATING_UNIVERSITIES } from '../data/universities';
import { fetchLivePerformances, isSupabaseConfigured } from '../services/api';
import type { PerformanceItem } from '../types';
import {
  RoleGuard,
  safeMailtoHref,
  safeTelHref,
  youtubeLiveEmbedUrl,
  youtubeWatchUrl,
} from '../utils/helpers';
import { InstallCard, ResilientImg } from '../components/ui';
import { EmergencyNumbersSection } from '../components/EmergencyNumbersSection';
import { FestivalSpiritCarousel } from '../components/FestivalSpiritCarousel';
import { DailyBitesSection } from '../components/DailyBitesSection';
import { dedupePoll, isTabActiveAndOnline, serializeForCompare } from '../utils/polling';

const BROCHURE_PATH = '/assets/aistudio/Kashi_compressed_6a31b784.pdf';

export function HomePage() {
  const {
    s,
    officialContent,
    events,
    venues,
    prefs,
    navigate,
    isStandalone,
    youtubeLiveUrl,
    staff,
    openAdminPanel,
    showToast,
  } = useApp();

  const handleCopyPhone = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      showToast(`Copied ${num}`, 'success');
    } catch {
      showToast(`Number: ${num}`, 'info');
    }
  };

  const contacts = officialContent?.contacts || [];
  const fest = officialContent?.festival;
  const eventsCount = events.length;
  const venuesCount = venues.length;
  const universitiesCount = PARTICIPATING_UNIVERSITIES.length;
  const savedCount = prefs.savedEventIds.length;

  const liveEmbedUrl = youtubeLiveEmbedUrl(youtubeLiveUrl);
  const liveWatchUrl = youtubeWatchUrl(youtubeLiveUrl);

  const [livePerformances, setLivePerformances] = useState<PerformanceItem[]>([]);

  const lastLiveHashRef = useRef('');

  const loadLiveNow = useCallback(async (force = false) => {
    if (!isSupabaseConfigured() || !isTabActiveAndOnline()) return;
    try {
      const rows = await dedupePoll(
        'live-performances',
        () => fetchLivePerformances(),
        { minIntervalMs: 8_000, force },
      );
      if (!rows) return;
      const nextHash = serializeForCompare(rows);
      if (nextHash && lastLiveHashRef.current === nextHash) return;
      if (nextHash) lastLiveHashRef.current = nextHash;
      setLivePerformances(rows);
    } catch {
      // Keep last known live items on transient failures
    }
  }, []);

  useEffect(() => {
    void loadLiveNow();
    const intervalId = window.setInterval(() => {
      if (isTabActiveAndOnline()) {
        void loadLiveNow();
      }
    }, 60_000);
    const onVisibilityChange = () => {
      if (isTabActiveAndOnline()) {
        void loadLiveNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadLiveNow]);

  const [canHoverFine, setCanHoverFine] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onChange = (event: MediaQueryListEvent) => setCanHoverFine(event.matches);
    setCanHoverFine(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const eventMap = new Map(events.map((ev) => [ev.id, ev]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));

  const tileArtMap: Record<string, { src: string; variant: string }> = {
    '/events': { src: '/images/img_cultural_music_dance.webp', variant: 'events' },
    '/venues': { src: '/src/assets/images/tile_venues_illustration_1798859893570.jpg', variant: 'venues' },
    '/accommodation': { src: '/src/assets/images/tile_stay_illustration_1798859894027.jpg', variant: 'stay' },
    '/gallery': { src: '/src/assets/images/tile_gallery_illustration_1798859893041.jpg', variant: 'gallery' },
    '/lost-found': { src: '/src/assets/images/tile_lost_found_illustration_1798859894322.jpg', variant: 'lost-found' },
    '/committee': { src: '/src/assets/images/tile_committee_illustration_1798859895122.jpg', variant: 'committee' },
    '/universities': { src: '/src/assets/images/tile_universities_illustration_1798859894650.jpg', variant: 'universities' },
    '/rules-info': { src: '/images/img_theatre_literary_arts.webp', variant: 'rules' },
    '/about': { src: '/images/img_bhu_hero_banner.webp', variant: 'about' },
  };

  // Explore grid: 4x3 on desktop (Events spans 2 cols), Events full width + 2 cols on mobile
  const exploreItems = [
    {
      path: '/events',
      Icon: Calendar,
      tone: 'rani',
      title: s.tile_events,
      sub: eventsCount > 0 ? `${eventsCount} ${s.events_count_suffix} · ${s.tile_events_sub}` : s.tile_events_sub,
      lead: true,
    },
    {
      path: '/venues',
      Icon: Compass,
      tone: 'violet',
      title: s.tile_venues,
      sub: venuesCount > 0 ? `${venuesCount} · ${s.tile_venues_sub}` : s.tile_venues_sub,
      lead: false,
    },
    {
      path: '/accommodation',
      Icon: Building2,
      tone: 'marigold',
      title: s.tile_accommodation,
      sub: s.tile_accommodation_sub,
      lead: false,
    },
    {
      path: '/gallery',
      Icon: Images,
      tone: 'teal',
      title: s.tile_gallery,
      sub: s.tile_gallery_sub,
      lead: false,
    },
    {
      path: '/lost-found',
      Icon: Package,
      tone: 'maroon',
      title: s.tile_lost_found,
      sub: s.tile_lost_found_sub,
      lead: false,
    },
    {
      path: '/committee',
      Icon: Users,
      tone: 'indigo',
      title: s.tile_committee,
      sub: s.tile_committee_sub,
      lead: false,
    },
    {
      path: '/universities',
      Icon: GraduationCap,
      tone: 'plum',
      title: s.tile_universities,
      sub: universitiesCount > 0 ? `${universitiesCount} · ${s.tile_universities_sub}` : s.tile_universities_sub,
      lead: false,
    },
    {
      path: '/rules-info',
      Icon: Gavel,
      tone: 'saffron',
      title: s.tile_rules_info,
      sub: s.tile_rules_info_sub,
      lead: false,
    },
    {
      path: '/about',
      Icon: Info,
      tone: 'emerald',
      title: s.tile_about,
      sub: s.tile_about_sub,
      lead: false,
    },
    {
      path: '/schedule',
      Icon: BookmarkCheck,
      tone: 'ganga',
      title: s.tile_schedule,
      sub: savedCount > 0 ? `${savedCount} · ${s.tile_schedule_sub}` : s.tile_schedule_sub,
      lead: false,
    },
    {
      path: '/settings',
      Icon: Settings,
      tone: 'gold',
      title: s.tile_settings,
      sub: s.tile_settings_sub,
      lead: false,
    },
  ];

  return (
    <div className="home-layout">
      <h1 className="sr-only">{s.welcome_title}</h1>

      {/* 0. YouTube Live Stream Banner (replaces Daily Bites when active), otherwise Daily Bites */}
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
      ) : (
        <DailyBitesSection />
      )}

      {/* 0b. Live "Performing now" section — shown only when active */}
      {livePerformances.length > 0 ? (
        <section className="home-section perf-live-section stack-sm" aria-label={s.live_now_heading}>
          <div className="row-between-wrap">
            <h2 className="section-title row-center">
              <span className="perf-badge perf-badge-live">
                <span className="perf-live-dot" aria-hidden="true" />
                {s.live_now_heading}
              </span>
            </h2>
            <div className="row-wrap">
              <span className="text-xs muted-text">{s.live_refreshing_hint}</span>
              {staff && RoleGuard.canManageLiveStatus(staff.role, staff.disabled) ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => openAdminPanel({ tab: 'live_status' })}
                >
                  Manage Sequence
                </button>
              ) : null}
            </div>
          </div>
          <div className="perf-live-grid">
            {livePerformances.map((item) => {
              const ev = eventMap.get(item.eventId);
              const eventTitle = ev ? ev.title : item.eventId;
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
      ) : null}

      {/* 1. Festival Spirit — dynamic auto-scrolling gallery powered by existing Gallery data */}
      <FestivalSpiritCarousel />

      {/* 2. Explore — Admin Panel (own full-width row), unified 4x3 Explore grid on desktop */}
      <section className="home-section stack-sm" aria-label={s.quick_access}>
        <div className="section-header">
          <h2 className="section-title">{s.quick_access}</h2>
        </div>
        <div className="quick-access-stack">
          {staff && !staff.disabled ? (
            <button
              type="button"
              className="quick-tile quick-tile-lead quick-tile-admin quick-tile-tone-maroon"
              onClick={openAdminPanel}
            >
              <span className="quick-tile-top">
                <span className="quick-tile-icon" aria-hidden="true">
                  <ShieldCheck size={104} strokeWidth={1.5} />
                </span>
              </span>
              <span className="quick-tile-body">
                <span className="quick-tile-title">
                  Admin Panel
                </span>
                <span className="quick-tile-sub">{staff.displayName || staff.userId}</span>
              </span>
            </button>
          ) : null}
          <div className="quick-access-grid">
            {exploreItems.map((item) => {
              const Icon = item.Icon;
              const art = tileArtMap[item.path];
              const tileClass = item.lead
                ? `quick-tile quick-tile-lead quick-tile-events quick-tile-illustrated quick-tile-art-events quick-tile-tone-${item.tone}`
                : art
                  ? `quick-tile quick-tile-illustrated quick-tile-art-${art.variant} quick-tile-tone-${item.tone}`
                  : `quick-tile quick-tile-tone-${item.tone}`;
              return (
                <a
                  key={`${item.path}-${item.title}`}
                  href={item.path}
                  className={tileClass}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.path);
                  }}
                >
                  {art && (!art.src.startsWith('/src/assets/images/') || canHoverFine) ? (
                    <img
                      src={art.src}
                      alt=""
                      aria-hidden="true"
                      className="quick-tile-bg-img"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <span className="quick-tile-top">
                    <span className="quick-tile-icon" aria-hidden="true">
                      <Icon size={item.lead ? 116 : 84} strokeWidth={1.5} />
                    </span>
                  </span>
                  <span className="quick-tile-body">
                    <span className="quick-tile-title">{item.title}</span>
                    <span className="quick-tile-sub">{item.sub}</span>
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Brochure + Install App utility band */}
      <section
        className={
          !isStandalone ? 'home-section utility-strip' : 'home-section utility-strip utility-strip-single'
        }
      >
        <div className="brochure-bar">
          <div className="brochure-bar-copy">
            <h2 className="utility-heading">{s.official_brochure_title}</h2>
            <p className="m-0 text-sm muted-text">{s.official_brochure_sub}</p>
          </div>
          <div className="brochure-bar-actions">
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

      {/* 5. Festival Contacts — separate from BHU Emergency Numbers */}
      {contacts.length > 0 ? (
        <section className="home-section stack-sm" aria-labelledby="home-festival-contacts-heading">
          <div className="section-header">
            <h2 id="home-festival-contacts-heading" className="section-title">Festival Contacts</h2>
            <div className="row-wrap">
              {staff && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => openAdminPanel({ tab: 'contacts' })}
                >
                  Edit
                </button>
              ) : null}
              <a
                href="/help"
                className="text-link text-sm"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/help');
                }}
              >
                {s.nav_help}
              </a>
            </div>
          </div>
          <div className="contacts-glass-card">
            <div className="editorial-list">
            {contacts.map((c) => (
              <div key={`${c.name}-${c.role}`} className="editorial-row stack-xs">
                <div className="stack-xs">
                  <div className="font-bold">{c.name}</div>
                  {c.role ? <div className="text-xs muted-text">{c.role}</div> : null}
                  {c.phone || c.email ? (
                    <div className="text-sm muted-text info-line-value">
                      {c.phone || c.email}
                    </div>
                  ) : null}
                </div>
                {c.phone ? (
                  <div className="row-wrap">
                    <a
                      href={safeTelHref(c.phone)}
                      className="contact-action-btn contact-action-call"
                      aria-label={`Call ${c.name} at ${c.phone}`}
                    >
                      <Phone size={15} aria-hidden="true" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      className="contact-action-btn"
                      aria-label={`Copy phone number for ${c.name}`}
                      onClick={() => void handleCopyPhone(c.phone || '')}
                    >
                      <Copy size={15} aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                ) : c.email ? (
                  <div className="row-wrap">
                    <a
                      href={safeMailtoHref(c.email, fest?.brandName || s.welcome_title)}
                      className="contact-action-btn"
                    >
                      {s.email_now}
                    </a>
                  </div>
                ) : null}
              </div>
            ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 6. BHU Emergency Numbers — compact shared layout */}
      <EmergencyNumbersSection
        headingId="home-emergency-heading"
        className="home-section"
        onCopyPhone={handleCopyPhone}
        actionLink={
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
        }
      />
    </div>
  );
}
