import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  BookmarkCheck,
  Building2,
  Calendar,
  ChevronRight,
  Compass,
  FileText,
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
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { BHU_EMERGENCY_GROUPS, OFFICIAL_MESSAGES } from '../data/staticContent';
import { fetchLivePerformances, isSupabaseConfigured } from '../services/api';
import type { PerformanceItem } from '../types';
import {
  categorySlug,
  formatEventDate,
  getEventStartTimestampMs,
  safeMailtoHref,
  safeTelHref,
  startTimeToMinutes,
  youtubeLiveEmbedUrl,
  youtubeWatchUrl,
} from '../utils/helpers';
import { CategoryIcon, InstallCard, LightboxModal, ResilientImg } from '../components/ui';
import {
  FestMarquee,
  RevealSection,
  StaggerGrid,
  StaggerItem,
  heroStaggerContainer,
  heroStaggerItem,
} from '../components/MotionPrimitives';

const BROCHURE_PATH = '/brochure/Kashi_Yuva_Mahotsav_2027_Brochure.pdf';
const FEST_START_MS = new Date('2027-01-06T00:00:00+05:30').getTime();

export function HomePage() {
  const {
    s,
    officialContent,
    events,
    venues,
    notices,
    gallery,
    prefs,
    navigate,
    isStandalone,
    youtubeLiveUrl,
    staff,
    openAdminPanel,
    dataSource,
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
  const [lightboxItem, setLightboxItem] = useState<{
    badge?: string;
    imgSrc: string;
    title: string;
    caption?: string;
  } | null>(null);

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

  const [nowSec, setNowSec] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowSec(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const eventMap = new Map(events.map((ev) => [ev.id, ev]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const liveEventIds = new Set(livePerformances.map((p) => p.eventId));
  const nowMinuteKey = Math.floor(Date.now() / 60_000);

  const upNextEvents = useMemo(() => {
    const expanded = events.flatMap((ev) => {
      const slots = [
        {
          day: ev.day,
          startTime: ev.startTime,
          venueId: ev.venueId,
          label: ev.additionalSlots?.length ? 'First 9 plays' : '',
        },
        ...(ev.additionalSlots || []).map((slot) => ({
          day: slot.day,
          startTime: slot.startTime || ev.startTime,
          venueId: slot.venueId || ev.venueId,
          label: slot.label || '',
        })),
      ];
      return slots.map((slot) => ({
        ...ev,
        slotKey: `${ev.id}-${slot.day}-${slot.startTime}`,
        day: slot.day,
        startTime: slot.startTime,
        venueId: slot.venueId,
        slotLabel: slot.label,
        startMs: getEventStartTimestampMs({ day: slot.day, startTime: slot.startTime }),
      }));
    });

    const nowMs = nowMinuteKey * 60_000;
    if (nowMs < FEST_START_MS) {
      return expanded
        .filter((ev) => ev.day === 1)
        .sort(
          (a, b) =>
            startTimeToMinutes(a.startTime) - startTimeToMinutes(b.startTime) ||
            a.title.localeCompare(b.title),
        )
        .slice(0, 3);
    }

    return expanded
      .filter((ev) => ev.startMs != null && ev.startMs > nowMs)
      .sort((a, b) => (a.startMs || 0) - (b.startMs || 0) || a.title.localeCompare(b.title))
      .slice(0, 3);
  }, [events, nowMinuteKey]);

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
  const featuredGallery =
    dataSource === 'supabase' || !isSupabaseConfigured()
      ? gallery.filter((g) => g.status !== 'pending' && g.featured)
      : [];
  const diffSec = Math.max(0, Math.floor((FEST_START_MS - nowSec) / 1000));
  const cdDays = Math.floor(diffSec / 86400);
  const cdHours = Math.floor((diffSec % 86400) / 3600);
  const cdMins = Math.floor((diffSec % 3600) / 60);
  const cdSecs = diffSec % 60;
  const festStarted = nowSec >= FEST_START_MS;

  const secondaryQuickList = quickAccessItems.filter(
    (item) => !['/events', '/venues', '/notices', '/help'].includes(item.path),
  );

  return (
    <div className="home-layout">
      {/* Cinematic Full-Bleed Festival Hero */}
      <section className="hero-cinematic" aria-label={s.welcome_title}>
        <div className="hero-cinematic-media" aria-hidden="true">
          <img
            src="/images/img_bhu_hero_banner.webp"
            alt=""
            className="hero-cinematic-img"
            width={1200}
            height={800}
            fetchPriority="high"
            decoding="async"
          />
          <div className="hero-cinematic-gradient" />
        </div>

        <motion.div
          className="hero-cinematic-inner"
          variants={heroStaggerContainer}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={heroStaggerItem} className="hero-kicker-row">
            <span className="hero-kicker-pill">
              <Sparkles size={14} aria-hidden="true" />
              {isHi
                ? 'एआईयू 40वाँ उत्तर मध्य क्षेत्रीय अंतर-विश्वविद्यालय युवा महोत्सव'
                : 'AIU 40th North Central Zone Inter-University Youth Festival'}
            </span>
          </motion.div>

          <motion.h1 variants={heroStaggerItem} className="hero-cinematic-title">
            {s.welcome_title}
          </motion.h1>

          <motion.p variants={heroStaggerItem} className="hero-cinematic-sub">
            {isHi
              ? '6–10 जनवरी 2027 · काशी हिन्दू विश्वविद्यालय, वाराणसी'
              : '6–10 January 2027 · Banaras Hindu University, Varanasi'}
          </motion.p>

          <motion.div variants={heroStaggerItem} className="hero-countdown-bar">
            {!festStarted ? (
              <div className="hero-countdown-grid" aria-label={isHi ? 'महोत्सव उल्टी गिनती' : 'Festival countdown'}>
                <div className="hero-cd-box">
                  <span className="hero-cd-num">{cdDays}</span>
                  <span className="hero-cd-label">{isHi ? 'दिन' : 'Days'}</span>
                </div>
                <div className="hero-cd-box">
                  <span className="hero-cd-num">{String(cdHours).padStart(2, '0')}</span>
                  <span className="hero-cd-label">{isHi ? 'घंटे' : 'Hours'}</span>
                </div>
                <div className="hero-cd-box">
                  <span className="hero-cd-num">{String(cdMins).padStart(2, '0')}</span>
                  <span className="hero-cd-label">{isHi ? 'मिनट' : 'Mins'}</span>
                </div>
                <div className="hero-cd-box hero-cd-box-sec">
                  <span className="hero-cd-num">{String(cdSecs).padStart(2, '0')}</span>
                  <span className="hero-cd-label">{isHi ? 'सेकंड' : 'Secs'}</span>
                </div>
              </div>
            ) : (
              <div className="hero-live-pill">
                <span className="home-live-dot" aria-hidden="true" />
                {isHi ? 'उत्सव अभी लाइव है' : 'Festival Live Now · 6–10 Jan 2027'}
              </div>
            )}
          </motion.div>

          <motion.div variants={heroStaggerItem} className="hero-cta-row">
            <button
              type="button"
              className="btn hero-btn-primary"
              onClick={() => navigate('/events')}
            >
              <Calendar size={17} aria-hidden="true" />
              {isHi ? 'कार्यक्रम देखें' : 'Explore Events'}
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn hero-btn-glass"
              onClick={() => navigate('/rules-info')}
            >
              <Gavel size={17} aria-hidden="true" />
              {isHi ? 'नियम व पंजीकरण जानकारी' : 'Rules & Contingent Info'}
            </button>
            <a
              href={BROCHURE_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="btn hero-btn-ghost"
            >
              <FileText size={16} aria-hidden="true" />
              {s.view_brochure}
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* Infinite Festival Highlights Marquee */}
      <FestMarquee isHi={isHi} />

      {/* Editorial About & Key Festival Numbers */}
      <RevealSection className="home-section home-about-band" ariaLabel={s.about_festival_title}>
        <div className="home-about-copy stack-xs">
          <span className="home-eyebrow">{isHi ? 'महोत्सव परिचय' : 'About the Festival'}</span>
          <h2 className="section-title">
            {isHi
              ? 'काशी की सांस्कृतिक विरासत और युवा प्रतिभा का संगम'
              : 'Where Campus Youth Culture Meets the Spirit of Kashi'}
          </h2>
          <p className="m-0 text-sm muted-text leading-relaxed">
            {isHi
              ? 'भारतीय विश्वविद्यालय संघ (AIU) के तत्वावधान में काशी हिन्दू विश्वविद्यालय द्वारा आयोजित 40वाँ उत्तर मध्य क्षेत्रीय युवा महोत्सव।'
              : 'Hosted by Banaras Hindu University under the Association of Indian Universities (AIU), bringing together university contingents across Music, Dance, Theatre, Literary, and Fine Arts.'}
          </p>
          <div className="row-wrap mt-xs">
            <a
              href="/about"
              className="text-link text-sm font-bold row-center"
              onClick={(e) => {
                e.preventDefault();
                navigate('/about');
              }}
            >
              {s.tile_about}
              <ChevronRight size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="home-stats-grid">
          <div className="home-stat-card">
            <span className="home-stat-value">{eventsCount > 0 ? eventsCount : 32}</span>
            <span className="home-stat-label">{isHi ? 'प्रतियोगिताएँ व कार्यक्रम' : 'Events & Competitions'}</span>
          </div>
          <div className="home-stat-card">
            <span className="home-stat-value">{venuesCount > 0 ? venuesCount : 5}</span>
            <span className="home-stat-label">{isHi ? 'आधिकारिक परिसर स्थल' : 'BHU Campus Venues'}</span>
          </div>
          <div className="home-stat-card">
            <span className="home-stat-value">5</span>
            <span className="home-stat-label">{isHi ? 'सांस्कृतिक श्रेणियाँ' : 'Art & Literary Streams'}</span>
          </div>
          <div className="home-stat-card">
            <span className="home-stat-value">6–10 Jan</span>
            <span className="home-stat-label">{isHi ? 'महोत्सव तिथियाँ 2027' : 'Festival Dates 2027'}</span>
          </div>
        </div>
      </RevealSection>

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
      ) : null}

      {/* 0c. Up next — swipeable row of the next 3 events (first 3 of Day 1 before the festival) */}
      {upNextEvents.length > 0 ? (
        <section className="home-section stack-sm" aria-label={isHi ? 'अगला कार्यक्रम' : 'Up next'}>
          <div className="section-header">
            <h2 className="section-title">{isHi ? 'अगला कार्यक्रम' : 'Up next'}</h2>
            <a
              href="/events"
              className="text-link text-sm"
              onClick={(e) => {
                e.preventDefault();
                navigate('/events');
              }}
            >
              {s.nav_events}
            </a>
          </div>
          <div className="up-next-row">
            {upNextEvents.map((ev) => {
              const catSlug = categorySlug(ev.category) || 'miscellaneous';
              const primaryTitle = isHi && ev.hindiName ? ev.hindiName : ev.title;
              const venueName = venueMap.get(ev.venueId)?.name || s.to_be_announced;
              const dayText = formatDay(prefs.lang, ev.day);
              const dateLabel = formatEventDate(ev.day, prefs.lang);
              const href = `/events/${encodeURIComponent(ev.id)}`;
              const isLiveNow = liveEventIds.has(ev.id);
              return (
                <a
                  key={ev.slotKey}
                  href={href}
                  className={`up-next-card cat-tone-${catSlug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(href);
                  }}
                >
                  <div className="up-next-top">
                    <span className="up-next-time">
                      {ev.startTime || 'TBA'}
                    </span>
                    {isLiveNow ? (
                      <span className="event-live-badge">
                        <span className="event-live-dot" aria-hidden="true" />
                        {isHi ? 'अभी लाइव' : 'Live now'}
                      </span>
                    ) : (
                      <span className="up-next-cat">
                        <CategoryIcon category={ev.category} size={13} />
                      </span>
                    )}
                  </div>
                  <div className="up-next-title">{primaryTitle}</div>
                  <div className="up-next-meta">
                    <span>{[dayText, dateLabel].filter(Boolean).join(' · ')}</span>
                    <span className="event-meta-venue">
                      <MapPin size={13} aria-hidden="true" />
                      {venueName}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 1. Quick Access grid — 12 festival-coloured tiles */}
      <section className="home-section stack-sm" aria-label={s.quick_access}>
        <div className="section-header">
          <h2 className="section-title">{s.quick_access}</h2>
        </div>
        <div className="quick-access-grid">
          <a
            href="/events"
            className="quick-tile quick-tile-lead quick-tone-rani"
            onClick={(e) => {
              e.preventDefault();
              navigate('/events');
            }}
          >
            <div className="quick-tile-top">
              <span className="quick-tile-icon" aria-hidden="true">
                <Calendar size={28} />
              </span>
            </div>
            <div className="quick-tile-body">
              <span className="quick-tile-title">{s.tile_events}</span>
              <span className="quick-tile-sub">
                {eventsCount > 0 ? `${eventsCount} ${s.events_count_suffix} · ${s.tile_events_sub}` : s.tile_events_sub}
              </span>
            </div>
          </a>
          {staff && !staff.disabled ? (
            <button
              type="button"
              className="quick-tile quick-tile-lead quick-tone-indigo"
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
        <div className="quick-list">
          {secondaryQuickList.map((item) => {
            const Icon = item.Icon;
            return (
              <a
                key={`${item.path}-${item.title}`}
                href={item.path}
                className="quick-list-row"
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
              >
                <span className="quick-list-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div className="flex-1 stack-xs">
                  <span className="font-bold text-sm">{item.title}</span>
                  <span className="text-xs muted-text">{item.sub}</span>
                </div>
                <ChevronRight size={16} className="muted-text" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </section>

      {/* 2. Featured Gallery Highlights (selected by Super Admin) */}
      {featuredGallery.length > 0 ? (
        <section className="home-section stack-sm" aria-label={s.gallery_title}>
          <div className="section-header">
            <h2 className="section-title">
              {prefs.lang === 'hi' ? 'प्रमुख झलकियाँ' : 'Featured Photos'}
            </h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => navigate('/gallery')}
            >
              {s.nav_gallery}
            </button>
          </div>
          <div className="gallery-grid">
            {featuredGallery.map((item) => (
              <article key={item.id} className="fest-card gallery-card">
                <button
                  type="button"
                  className="gallery-thumb-btn"
                  onClick={() =>
                    setLightboxItem({
                      badge: `Day ${item.day}`,
                      imgSrc: item.imageKey,
                      title: item.title,
                      caption: item.caption || item.title,
                    })
                  }
                >
                  <ResilientImg
                    src={item.imageKey}
                    alt={item.caption || item.title}
                    className="gallery-thumb"
                    loading="lazy"
                  />
                </button>
                <div className="fest-card-pad stack-xs">
                  <span className="pill pill-primary">Day {item.day}</span>
                  <div className="text-sm font-semibold">{item.caption || item.title}</div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* 2. Festival Spirit Showcase */}
      <RevealSection className="home-section stack-sm" ariaLabel={s.fest_showcase_heading}>
        <div className="section-header">
          <h2 className="section-title">{s.fest_showcase_heading}</h2>
        </div>
        <StaggerGrid className="fest-showcase-grid">
          {showcaseItems.map((card) => (
            <StaggerItem key={card.title}>
              <a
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
            </StaggerItem>
          ))}
        </StaggerGrid>
      </RevealSection>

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
          <div className="fest-card fest-card-pad stack-xs">
            <div className="font-bold text-sm">{isHi ? 'पुलिस (आपातकालीन)' : 'Police (Emergency)'}</div>
            <div className="row-wrap">
              <a href="tel:112" className="btn btn-danger btn-sm">
                <Phone size={14} aria-hidden="true" />
                112
              </a>
            </div>
          </div>
          <div className="fest-card fest-card-pad stack-xs">
            <div className="font-bold text-sm">{isHi ? 'एम्बुलेंस (आपातकालीन)' : 'Ambulance (Emergency)'}</div>
            <div className="row-wrap">
              <a href="tel:108" className="btn btn-danger btn-sm">
                <Phone size={14} aria-hidden="true" />
                108
              </a>
              <a href="tel:05422369088" className="btn btn-danger btn-sm">
                <Phone size={14} aria-hidden="true" />
                0542 2369 088
              </a>
            </div>
          </div>
        </div>
        <details className="accordion-item">
          <summary className="accordion-summary">
            <span>{isHi ? 'अन्य BHU आपातकालीन नंबर' : 'More BHU Emergency Helplines'}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          <div className="accordion-body home-emergency-grid">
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
        </details>
      </section>
      <LightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
}
