import React from 'react';
import {
  ArrowRight,
  Bookmark,
  Building2,
  Calendar,
  Compass,
  Image as ImageIcon,
  Mail,
  Megaphone,
  Package,
  Phone,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OFFICIAL_MESSAGES, getInitials } from '../data/staticContent';
import { safeMailtoHref, safeTelHref } from '../utils/helpers';
import { SectionHeader } from '../components/ui';

export function HomePage() {
  const { navigate, s, prefs, officialContent, events, venues, unreadCount } = useApp();

  const primaryTiles = [
    {
      path: '/events',
      label: s.tile_events,
      sub: s.tile_events_sub,
      meta: prefs.lang === 'hi' ? `${events.length} आयोजन` : `${events.length} events`,
      Icon: Calendar,
      accent: 'text-bhu-maroon bg-bhu-maroon-container/60',
    },
    {
      path: '/venues',
      label: s.tile_venues,
      sub: s.tile_venues_sub,
      meta: prefs.lang === 'hi' ? `${venues.length} स्थल` : `${venues.length} venues`,
      Icon: Compass,
      accent: 'text-bhu-indigo bg-bhu-indigo/10',
    },
    {
      path: '/settings',
      label: s.tile_schedule,
      sub: s.tile_schedule_sub,
      meta:
        prefs.savedEventIds.length > 0
          ? prefs.lang === 'hi'
            ? `${prefs.savedEventIds.length} सहेजे गए`
            : `${prefs.savedEventIds.length} saved`
          : prefs.lang === 'hi'
            ? 'कोई सहेजा नहीं'
            : 'Personal list',
      Icon: Bookmark,
      accent: 'text-bhu-maroon-dark bg-bhu-sand',
    },
  ];

  const secondaryTiles = [
    {
      path: '/notices',
      label: s.tile_notices,
      sub: s.tile_notices_sub,
      badge: unreadCount > 0 ? unreadCount : 0,
      Icon: Megaphone,
    },
    {
      path: '/gallery',
      label: s.tile_gallery,
      sub: s.tile_gallery_sub,
      badge: 0,
      Icon: ImageIcon,
    },
    {
      path: '/accommodation',
      label: s.tile_accommodation,
      sub: s.tile_accommodation_sub,
      badge: 0,
      Icon: Building2,
    },
    {
      path: '/lost-found',
      label: s.tile_lost_found,
      sub: s.tile_lost_found_sub,
      badge: 0,
      Icon: Package,
    },
  ];

  const moreLinks = [
    { path: '/committee', label: s.tile_committee },
    { path: '/rules-info', label: s.tile_rules_info },
    { path: '/about', label: s.tile_about },
    { path: '/help', label: s.nav_help },
    { path: '/settings', label: s.tile_settings },
  ];

  const featuredMessages = OFFICIAL_MESSAGES.slice(0, 2);
  const contacts = officialContent.contacts || [];

  return (
    <div className="flex flex-col gap-10">
      {/* Quiet intro & Primary destinations */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5 max-w-2xl">
          <p className="m-0 text-base sm:text-lg text-bhu-ink-muted leading-relaxed">
            {s.welcome_desc}
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <SectionHeader title={s.quick_access} />

          {/* Tier 1: Primary destinations */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {primaryTiles.map(({ path, label, sub, meta, Icon, accent }) => (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                className="group text-left bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col justify-between gap-4 hover:border-bhu-gold hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`inline-flex items-center justify-center w-11 h-11 rounded ${accent} shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-semibold text-bhu-ink-muted tabular-nums">
                    {meta}
                  </span>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-display text-xl font-bold text-bhu-ink group-hover:text-bhu-maroon transition-colors">
                      {label}
                    </span>
                    <span className="text-sm text-bhu-ink-muted">{sub}</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-bhu-maroon shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>

          {/* Tier 2: Secondary destinations */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {secondaryTiles.map(({ path, label, sub, badge, Icon }) => (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                className="group text-left bg-bhu-ivory border border-bhu-sand-border rounded px-4 py-3.5 flex items-center gap-3 hover:border-bhu-gold hover:bg-white transition-colors cursor-pointer min-h-[68px]"
              >
                <span className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-bhu-sand/80 text-bhu-maroon shrink-0">
                  <Icon className="w-[18px] h-[18px]" />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-bhu-maroon text-white text-[10px] font-bold leading-none inline-flex items-center justify-center border border-bhu-ivory tabular-nums">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex flex-col">
                  <span className="text-sm font-bold text-bhu-ink group-hover:text-bhu-maroon transition-colors truncate">
                    {label}
                  </span>
                  <span className="text-xs text-bhu-ink-muted truncate">{sub}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Tier 3: Subtle hairline utility links */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-2 border-t border-bhu-sand-border/80">
            <span className="text-xs font-bold uppercase tracking-wider text-bhu-ink-muted">
              {s.more_links_heading}
            </span>
            {moreLinks.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
                className="inline-flex items-center min-h-[44px] text-sm font-semibold text-bhu-maroon hover:text-bhu-maroon-dark underline underline-offset-4"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Festival Info & Rules utility strip */}
      <section className="bg-bhu-sand/60 border border-bhu-sand-border rounded p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-bhu-maroon m-0">
            {s.official_brochure_title}
          </h2>
          <p className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">
            {s.official_brochure_sub}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/rules-info')}
            className="min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark transition-colors cursor-pointer"
          >
            {s.view_brochure}
          </button>
          <button
            type="button"
            onClick={() => navigate('/help')}
            className="min-h-[44px] px-4 py-2 rounded bg-bhu-ivory border border-bhu-maroon text-bhu-maroon text-sm font-bold hover:bg-white transition-colors cursor-pointer"
          >
            {s.download_brochure}
          </button>
        </div>
      </section>

      {/* Official Messages excerpt */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-bhu-ink m-0 text-balance">
            {s.dignitary_messages_heading}
          </h2>
          <a
            href="/messages"
            onClick={(e) => {
              e.preventDefault();
              navigate('/messages');
            }}
            className="inline-flex items-center gap-1 min-h-[44px] text-sm font-bold text-bhu-maroon hover:text-bhu-maroon-dark underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {s.all_messages_link}
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {featuredMessages.map((msg) => (
            <article
              key={msg.id}
              className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3"
            >
              <div className="flex items-center gap-3.5">
                {msg.photo ? (
                  <img
                    src={msg.photo}
                    alt={msg.name}
                    loading="lazy"
                    className="w-12 h-12 rounded-full object-cover object-top border border-bhu-gold bg-bhu-ivory shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 rounded-full bg-bhu-maroon text-bhu-gold border border-bhu-gold flex items-center justify-center font-display text-base font-bold shrink-0"
                  >
                    {getInitials(msg.name)}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-bhu-ink m-0 leading-snug">
                    {msg.name}
                  </h3>
                  <p className="m-0 text-xs sm:text-sm text-bhu-maroon font-semibold">
                    {msg.designation}
                  </p>
                </div>
              </div>
              <p className="m-0 text-sm text-bhu-ink-muted leading-relaxed line-clamp-4">
                {msg.paragraphs[0]}
              </p>
              <button
                type="button"
                onClick={() => navigate('/messages')}
                className="self-start inline-flex items-center gap-1 text-sm font-bold text-bhu-maroon hover:text-bhu-maroon-dark underline underline-offset-4 cursor-pointer min-h-[44px]"
              >
                {s.read_more}
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Festival Contacts list */}
      {contacts.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title={s.emergency_banner_title} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {contacts.map((c, idx) => {
              const tel = safeTelHref(c.phone);
              const mail = safeMailtoHref(c.email, 'Kashi Yuva Mahotsav 2027 Inquiry');
              return (
                <div
                  key={`${c.name}-${idx}`}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-bold text-bhu-ink">{c.name}</div>
                    <div className="text-xs sm:text-sm text-bhu-ink-muted">{c.role}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {tel && (
                      <a
                        href={tel}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-bhu-sand/70 hover:bg-bhu-sand text-bhu-maroon text-sm font-bold tabular-nums transition-colors"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span>{c.phone}</span>
                      </a>
                    )}
                    {mail && (
                      <a
                        href={mail}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-bhu-indigo/10 hover:bg-bhu-indigo/15 text-bhu-indigo text-sm font-bold transition-colors"
                      >
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>{s.email_now}</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
