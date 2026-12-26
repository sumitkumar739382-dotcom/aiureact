import { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Gavel,
  IdCard,
  Images,
  Info,
  Landmark,
  Mail,
  Megaphone,
  MessageSquareQuote,
  PackageSearch,
  Phone,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BHU_EMERGENCY_GROUPS, OFFICIAL_MESSAGES, resolveGalleryImage } from '../data/staticContent';
import { formatDay } from '../i18n/strings';
import {
  getDriveThumbnailUrl,
  isCompetitionEvent,
  safeMailtoHref,
  safeTelHref,
} from '../utils/helpers';
import { InstallCard, ResilientImg, SectionHeader } from '../components/ui';

const BROCHURE_PATH = '/brochure/Kashi_Yuva_Mahotsav_2027_Brochure.pdf';

export function HomePage() {
  const {
    s,
    officialContent,
    events,
    venues,
    notices,
    contingents,
    gallery,
    prefs,
    navigate,
    staff,
  } = useApp();

  const readSet = new Set(prefs.readNoticeIds);
  const unreadNoticesCount = notices.filter((n) => !readSet.has(n.id)).length;
  const myContingent = contingents.find((c) => c.id === prefs.myContingentId);
  const contacts = officialContent?.contacts || [];
  const fest = officialContent?.festival;
  const eventsCount = events.filter(
    (ev) => isCompetitionEvent(ev) || ev.id === 'cultural-procession',
  ).length;

  // Featured gallery carousel (exclude items without a resolvable image URL)
  const carouselItems = gallery
    .filter((g) => g.featured !== false)
    .map((g) => ({
      ...g,
      thumbSrc: getDriveThumbnailUrl(resolveGalleryImage(g.imageKey), 1000),
    }))
    .filter((g) => Boolean(g.thumbSrc))
    .sort((a, b) => a.order - b.order);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    if (carouselItems.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setCarouselIdx((prev) => (prev + 1) % carouselItems.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [carouselItems.length, carouselPaused]);

  const activeSlide =
    carouselItems.length > 0 ? carouselItems[carouselIdx % carouselItems.length] : null;

  const tiles = [
    {
      path: '/events',
      title: s.tile_events,
      sub: eventsCount > 0 ? `${eventsCount} ${s.events_count_suffix} · ${s.tile_events_sub}` : s.tile_events_sub,
      Icon: Calendar,
      badge: 0,
      emergency: false,
    },
    {
      path: '/venues',
      title: s.tile_venues,
      sub: venues.length > 0 ? `${venues.length} · ${s.tile_venues_sub}` : s.tile_venues_sub,
      Icon: Compass,
      badge: 0,
      emergency: false,
    },
    {
      path: '/accommodation',
      title: s.tile_accommodation,
      sub: s.tile_accommodation_sub,
      Icon: Landmark,
      badge: 0,
      emergency: false,
    },
    {
      path: '/gallery',
      title: s.tile_gallery,
      sub: s.tile_gallery_sub,
      Icon: Images,
      badge: 0,
      emergency: false,
    },
    {
      path: '/lost-found',
      title: s.tile_lost_found,
      sub: s.tile_lost_found_sub,
      Icon: PackageSearch,
      badge: 0,
      emergency: false,
    },
    {
      path: '/committee',
      title: s.tile_committee,
      sub: s.tile_committee_sub,
      Icon: IdCard,
      badge: 0,
      emergency: false,
    },
    {
      path: '/rules-info',
      title: s.tile_rules_info,
      sub: s.tile_rules_info_sub,
      Icon: Gavel,
      badge: 0,
      emergency: false,
    },
    {
      path: '/about',
      title: s.tile_about,
      sub: s.tile_about_sub,
      Icon: Info,
      badge: 0,
      emergency: false,
    },
    {
      path: '/notices',
      title: s.tile_notices,
      sub: s.tile_notices_sub,
      Icon: Megaphone,
      badge: unreadNoticesCount,
      emergency: false,
    },
    {
      path: '/help',
      title: s.tile_emergency,
      sub: s.tile_emergency_sub,
      Icon: ShieldAlert,
      badge: 0,
      emergency: true,
    },
    {
      path: '/settings',
      title: s.tile_schedule,
      sub: prefs.savedEventIds.length > 0 ? `${prefs.savedEventIds.length} · ${s.tile_schedule_sub}` : s.tile_schedule_sub,
      Icon: BookmarkCheck,
      badge: 0,
      emergency: false,
    },
    {
      path: '/settings',
      title: s.tile_settings,
      sub: s.tile_settings_sub,
      Icon: Settings,
      badge: 0,
      emergency: false,
    },
    ...(staff
      ? [
          {
            path: '/admin',
            title: s.tile_admin,
            sub: staff.role,
            Icon: ShieldCheck,
            badge: 0,
            emergency: false,
          },
        ]
      : []),
  ];

  return (
    <div className="stack-md">
      {/* Hero Text + Brochure Split */}
      <div className="home-hero-grid">
        <section className="hero-text">
          <span className="pill pill-saffron-solid">{s.date_pill}</span>
          <h1 className="hero-banner-title">
            {fest?.brandNameHindi
              ? `${fest.brandName} • ${fest.brandNameHindi}`
              : s.welcome_title}
          </h1>
          <p className="hero-banner-sub">
            {myContingent
              ? `${myContingent.universityName} (${myContingent.state})`
              : fest?.fullName
                ? `${fest.fullName} • ${fest.host}`
                : s.welcome_desc}
          </p>
        </section>

        {/* Official Brochure Card */}
        <section className="fest-card fest-card-primary fest-card-pad stack-sm">
          <div className="row-center">
            <span className="quick-tile-icon">
              <FileText size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="font-bold text-base">{s.official_brochure_title}</div>
              <div className="muted-text text-xs">{s.official_brochure_sub}</div>
            </div>
          </div>
          <div className="row-wrap">
            <a
              href={BROCHURE_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              <ExternalLink size={15} aria-hidden="true" />
              {s.view_brochure}
            </a>
            <a
              href={BROCHURE_PATH}
              download="Kashi_Yuva_Mahotsav_2027_Brochure.pdf"
              className="btn btn-secondary btn-sm"
            >
              <Download size={15} aria-hidden="true" />
              {s.download_brochure}
            </a>
          </div>
        </section>
      </div>

      {/* PWA Install Card */}
      <InstallCard />

      {/* Gallery Carousel */}
      {activeSlide ? (
        <section className="stack-sm">
          <div className="row-between">
            <SectionHeader title={s.gallery_title} icon={<Images size={18} aria-hidden="true" />} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/gallery')}
            >
              {s.view_details}
            </button>
          </div>
          <div
            className="fest-card gallery-carousel"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
          >
            <div
              className="gallery-slide"
              role="button"
              tabIndex={0}
              onClick={() => navigate('/gallery')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('/gallery');
                }
              }}
            >
              <ResilientImg
                src={activeSlide.thumbSrc}
                alt={activeSlide.title}
                loading="eager"
              />
              <div className="gallery-slide-scrim">
                <span className="pill pill-saffron-solid">
                  {formatDay(prefs.lang, activeSlide.day)}
                </span>
                <div className="gallery-slide-title">{activeSlide.title}</div>
                {activeSlide.caption ? (
                  <div className="gallery-slide-caption">{activeSlide.caption}</div>
                ) : null}
              </div>
            </div>
            {carouselItems.length > 1 ? (
              <>
                <button
                  type="button"
                  className="gallery-nav-btn prev"
                  aria-label="Previous photo"
                  onClick={() =>
                    setCarouselIdx((prev) => (prev - 1 + carouselItems.length) % carouselItems.length)
                  }
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="gallery-nav-btn next"
                  aria-label="Next photo"
                  onClick={() => setCarouselIdx((prev) => (prev + 1) % carouselItems.length)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <div className="gallery-dots">
                  {carouselItems.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      className={i === carouselIdx % carouselItems.length ? 'gallery-dot active' : 'gallery-dot'}
                      aria-label={`Slide ${i + 1}`}
                      onClick={() => setCarouselIdx(i)}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Quick Access Tile Grid */}
      <section className="stack-sm">
        <SectionHeader title={s.quick_access} />
        <div className="quick-grid">
          {tiles.map((tile) => {
            const Icon = tile.Icon;
            return (
              <button
                key={`${tile.path}-${tile.title}`}
                type="button"
                className={
                  tile.emergency
                    ? 'fest-card fest-card-clickable quick-tile emergency'
                    : 'fest-card fest-card-clickable quick-tile'
                }
                onClick={() => navigate(tile.path)}
              >
                <div className="quick-tile-top">
                  <span className="quick-tile-icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  {tile.badge > 0 ? <span className="pill pill-alert">{tile.badge}</span> : null}
                </div>
                <div>
                  <p className="quick-tile-title">{tile.title}</p>
                  <p className="quick-tile-sub">{tile.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Dignitary Messages Preview */}
      <section className="stack-sm">
        <div className="row-between">
          <SectionHeader
            title={s.messages_title}
            icon={<MessageSquareQuote size={18} aria-hidden="true" />}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/messages')}
          >
            {s.all_messages_link}
          </button>
        </div>
        <div className="grid-2">
          {OFFICIAL_MESSAGES.slice(0, 2).map((msg) => (
            <article
              key={msg.id}
              className="fest-card fest-card-clickable fest-card-pad row-start"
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
                width={80}
                height={96}
                loading="lazy"
              />
              <div className="flex-1 stack-xs">
                <h3 className="m-0 font-display text-base">{msg.name}</h3>
                <div className="text-xs muted-text font-semibold">{msg.designation}</div>
                <p className="m-0 text-sm muted-text">{`${msg.paragraphs[0].slice(0, 130)}…`}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Official Festival Contacts */}
      {contacts.length > 0 ? (
        <section className="fest-card fest-card-pad stack-sm">
          <SectionHeader
            title={s.emergency_contacts_title}
            icon={<Phone size={18} aria-hidden="true" />}
          />
          <div className="stack-sm">
            {contacts.map((c) => (
              <div key={`${c.name}-${c.role}`} className="fest-card fest-card-muted fest-card-pad row-between-wrap">
                <div className="min-w-0">
                  <div className="font-bold">{c.name}</div>
                  <div className="muted-text text-xs">{c.role}</div>
                  {c.phone ? (
                    <div className="text-danger font-semibold text-sm">{c.phone}</div>
                  ) : c.email ? (
                    <div className="text-primary font-semibold text-sm">{c.email}</div>
                  ) : null}
                </div>
                {c.phone ? (
                  <a href={safeTelHref(c.phone)} className="btn btn-danger btn-sm">
                    <Phone size={15} aria-hidden="true" />
                    {s.call_now}
                  </a>
                ) : c.email ? (
                  <a
                    href={safeMailtoHref(c.email, fest?.brandName || s.welcome_title)}
                    className="btn btn-outline btn-sm"
                  >
                    <Mail size={15} aria-hidden="true" />
                    {s.email_now}
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* BHU Emergency Contacts */}
      <section className="fest-card fest-card-alert fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <div className="row-center">
            <span className="alert-icon-circle">
              <ShieldAlert size={19} aria-hidden="true" />
            </span>
            <h2 className="m-0 font-display text-lg">{s.emergency_bhu_title}</h2>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/help')}
          >
            {s.nav_help}
          </button>
        </div>
        <div className="grid-2">
          {BHU_EMERGENCY_GROUPS.map((g) => (
            <div key={g.title} className="fest-card fest-card-pad stack-xs">
              <div className="font-bold text-sm">{g.title}</div>
              <div className="chip-row">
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
