import React from 'react';
import {
  Building2,
  Calendar,
  Compass,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Landmark,
  Megaphone,
  Package,
  Settings,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getActiveNavId } from '../utils/helpers';
import { FestivalHeroBanner } from './ui';

export function Layout({ children }: { children: React.ReactNode }) {
  const { route, navigate, s, online, unreadCount, toast, dismissToast, prefs } = useApp();
  const isHome = route.path === '/';
  const activeNavId = getActiveNavId(route.path);

  const primaryNav = [
    { id: 'home', path: '/', label: s.nav_home, Icon: Home, badge: 0 },
    { id: 'events', path: '/events', label: s.nav_events, Icon: Calendar, badge: 0 },
    { id: 'venues', path: '/venues', label: s.nav_venues, Icon: Compass, badge: 0 },
    { id: 'notices', path: '/notices', label: s.nav_notices, Icon: Megaphone, badge: unreadCount },
    { id: 'help', path: '/help', label: s.nav_help, Icon: HelpCircle, badge: 0 },
  ];

  const desktopExtras = [
    { id: 'gallery', path: '/gallery', label: s.nav_gallery, Icon: ImageIcon },
    { id: 'lost-found', path: '/lost-found', label: s.nav_lost_found, Icon: Package },
    { id: 'accommodation', path: '/accommodation', label: s.nav_accommodation, Icon: Building2 },
    { id: 'settings', path: '/settings', label: s.nav_settings, Icon: Settings },
  ];

  const toastClasses =
    toast?.variant === 'success'
      ? 'bg-status-success-bg text-status-success border-status-success'
      : toast?.variant === 'error'
        ? 'bg-status-error-bg text-status-error border-status-error'
        : toast?.variant === 'warning'
          ? 'bg-status-warning-bg text-status-warning border-status-warning'
          : 'bg-status-info-bg text-status-info border-status-info';

  return (
    <div className="flex min-h-screen bg-bhu-cream text-bhu-ink">
      <a
        href="#main-content"
        className="fixed -top-24 left-3 z-[999] min-h-[44px] inline-flex items-center px-4 py-2 rounded-sm bg-bhu-maroon text-white text-sm font-bold focus:top-3 focus:outline-3 focus:outline-bhu-gold transition-all"
      >
        {s.skip_to_content}
      </a>

      {/* Desktop sticky sidebar navigation rail */}
      <nav
        aria-label={s.primary_nav_label}
        className="hidden md:flex flex-col items-stretch gap-1.5 w-24 xl:w-52 px-2 xl:px-3 py-4 bg-bhu-ivory border-r border-bhu-sand-border sticky top-0 h-screen self-start overflow-y-auto shrink-0 z-40"
      >
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          aria-label={s.app_name}
          className="flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-2.5 px-1.5 py-2 mb-2 rounded hover:bg-bhu-sand/60 transition-colors"
        >
          <span className="w-11 h-11 rounded border-2 border-bhu-gold bg-bhu-maroon text-bhu-gold flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </span>
          <span className="hidden xl:block font-display text-sm font-bold text-bhu-maroon-dark leading-tight">
            {prefs.lang === 'hi' ? 'काशी युवा महोत्सव' : 'KYM 2027'}
          </span>
        </a>

        {primaryNav.map(({ id, path, label, Icon, badge }) => {
          const active = activeNavId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(path)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-2.5 min-h-[48px] px-1.5 xl:px-3.5 py-2 rounded text-xs xl:text-sm transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-bhu-maroon-container text-bhu-on-maroon font-bold'
                  : 'text-bhu-ink-muted hover:bg-bhu-sand hover:text-bhu-ink font-semibold'
              }`}
            >
              <span className="relative inline-flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-bhu-maroon text-white text-[11px] font-bold leading-none inline-flex items-center justify-center border-2 border-bhu-ivory tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}

        <div className="my-2 h-px bg-bhu-sand-border" />

        {desktopExtras.map(({ id, path, label, Icon }) => {
          const active = activeNavId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(path)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 xl:gap-2.5 min-h-[44px] px-1.5 xl:px-3.5 py-2 rounded text-xs xl:text-sm transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-bhu-maroon-container text-bhu-on-maroon font-bold'
                  : 'text-bhu-ink-muted hover:bg-bhu-sand hover:text-bhu-ink font-semibold'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {isHome ? (
          <header>
            <FestivalHeroBanner />
          </header>
        ) : (
          <header className="w-full bg-bhu-ivory">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              aria-label={s.welcome_title}
              className="block w-full bg-bhu-ivory"
            >
              <img
                src="/assets/aistudio/official_header_b626c0a2.png"
                alt={s.welcome_title}
                className="block w-full h-auto max-w-[1440px] mx-auto mix-blend-multiply"
              />
            </a>
          </header>
        )}

        {!online && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#3a1a1a] text-[#fff2c7] text-sm font-semibold text-center"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{s.offline_notice}</span>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-5 sm:py-6 focus:outline-none"
        >
          {children}
        </main>

        <footer className="mt-8 border-t border-bhu-gold/60 bg-bhu-ivory px-4 sm:px-8 pt-4 pb-24 md:pb-6">
          <div className="max-w-[1280px] mx-auto flex flex-col gap-3">
            <div className="w-full overflow-hidden">
              <img
                src="/assets/aistudio/official_footer_4e41f691.png"
                alt="Banaras Hindu University Gate and Varanasi Ghats"
                className="block w-full max-w-5xl h-auto mix-blend-multiply"
                loading="lazy"
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold text-bhu-maroon">
              {[
                { href: '/events', label: s.nav_events },
                { href: '/venues', label: s.nav_venues },
                { href: '/accommodation', label: s.nav_accommodation },
                { href: '/help', label: s.nav_help },
                { href: '/privacy', label: s.privacy_policy_title },
              ].map((lnk) => (
                <a
                  key={lnk.href}
                  href={lnk.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(lnk.href);
                  }}
                  className="inline-flex items-center min-h-[44px] underline underline-offset-4 hover:text-bhu-maroon-dark whitespace-nowrap"
                >
                  {lnk.label}
                </a>
              ))}
            </div>
            <p className="m-0 text-xs text-bhu-ink-muted">
              Kashi Yuva Mahotsav 2027 · Banaras Hindu University, Varanasi
            </p>
          </div>
        </footer>
      </div>

      {/* Mobile bottom dock */}
      <nav
        aria-label={s.mobile_nav_label}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around gap-0.5 px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] bg-bhu-ivory border-t border-bhu-sand-border"
      >
        {primaryNav.map(({ id, path, label, Icon, badge }) => {
          const active = activeNavId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(path)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 min-h-[48px] px-1 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                active
                  ? 'bg-bhu-maroon-container text-bhu-on-maroon font-bold'
                  : 'text-bhu-ink-muted hover:bg-bhu-sand font-semibold'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-5 h-5" />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-bhu-maroon text-white text-[10px] font-bold leading-none inline-flex items-center justify-center border border-bhu-ivory tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast host */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          onClick={dismissToast}
          className={`fixed left-1/2 -translate-x-1/2 bottom-20 md:bottom-6 z-[60] px-4 py-3 rounded border-[1.5px] text-sm font-bold shadow-lg max-w-[min(92vw,480px)] text-center cursor-pointer ${toastClasses}`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
