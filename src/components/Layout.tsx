import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Compass,
  HelpCircle,
  Home,
  Info,
  Megaphone,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ConsentBanner, ConsentPreferencesModal } from './ConsentBanner';
import { InstallGuideModal } from './ui';

function shouldShowFallbackBanner(path: string): boolean {
  return (
    path === '/' ||
    path === '/events' ||
    path.startsWith('/events/') ||
    path === '/notices' ||
    path.startsWith('/notices/')
  );
}

const MAIN_TAB_PATHS = new Set(['/', '/events', '/venues', '/notices', '/help']);

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    s,
    notices,
    prefs,
    isOnline,
    dataSource,
    fallbackReason,
    toast,
    swUpdateReady,
    applySwUpdate,
    staff,
    setConsentModalOpen,
  } = useApp();

  const [showCopyright, setShowCopyright] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  const isHome = route.path === '/';
  const isMainTab = MAIN_TAB_PATHS.has(route.path);
  const readSet = new Set(prefs.readNoticeIds);
  const unreadCount = notices.filter((n) => !readSet.has(n.id)).length;

  const mainTabs = [
    { path: '/', label: s.nav_home, Icon: Home, badge: 0 },
    { path: '/events', label: s.nav_events, Icon: Calendar, badge: 0 },
    { path: '/venues', label: s.nav_venues, Icon: Compass, badge: 0 },
    { path: '/notices', label: s.nav_notices, Icon: Megaphone, badge: unreadCount },
    { path: '/help', label: s.nav_help, Icon: HelpCircle, badge: 0 },
  ];

  const showFallback =
    isOnline && dataSource !== 'supabase' && shouldShowFallbackBanner(route.path);

  useEffect(() => {
    setNavHidden(false);
    lastScrollY.current = window.scrollY || 0;
  }, [route.path]);

  useEffect(() => {
    if (!isMainTab) {
      setNavHidden(false);
      return;
    }
    const update = () => {
      ticking.current = false;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (y <= 10 || (maxScroll > 0 && y >= maxScroll - 24)) {
        setNavHidden(false);
        lastScrollY.current = y;
        return;
      }
      const delta = y - lastScrollY.current;
      if (delta > 10) {
        setNavHidden(true);
        lastScrollY.current = y;
      } else if (delta < -10) {
        setNavHidden(false);
        lastScrollY.current = y;
      }
    };
    const onScroll = () => {
      if (!ticking.current) {
        ticking.current = true;
        window.requestAnimationFrame(update);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isMainTab]);

  return (
    <>
      <div className="status-bar-scrim" aria-hidden="true" />
      <a href="#main-content" className="skip-link">
        {s.skip_to_content}
      </a>

      <div className="app-shell">
        {isMainTab ? (
          <aside className="nav-rail" aria-label="Primary navigation">
            <button
              type="button"
              className="nav-rail-brand"
              aria-label={s.app_name}
              onClick={() => navigate('/')}
            >
              <img
                src="/assets/aistudio/launcher_emblem_0a95ae86.jpg"
                alt={s.app_name}
                className="nav-rail-brand-img"
                width={48}
                height={48}
              />
            </button>
            {mainTabs.map((tab) => {
              const Icon = tab.Icon;
              const active = route.path === tab.path;
              return (
                <button
                  key={tab.path}
                  type="button"
                  className={active ? 'nav-rail-item active' : 'nav-rail-item'}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(tab.path)}
                >
                  <span className="nav-icon-pill">
                    <Icon size={20} aria-hidden="true" />
                    {tab.badge > 0 ? (
                      <span className="badge-dot" aria-label={`${tab.badge} unread`}>
                        {tab.badge}
                      </span>
                    ) : null}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </aside>
        ) : null}

        <div className="main-column">
          <header id="site-header" className="official-page-header">
            {isHome ? (
              <picture className="official-header-picture">
                <source media="(min-width: 768px)" srcSet="/assets/aistudio/desktop_f9cb57b1.jpg" />
                <img
                  className="official-header-home"
                  src="/assets/aistudio/mobile_d495e1e4.jpg"
                  width={1200}
                  height={800}
                  fetchPriority="high"
                  alt="Kashi Yuva Mahotsav 2027 — AIU 40th Inter-University North Central Zone Youth Festival, Banaras Hindu University"
                />
              </picture>
            ) : (
              <a href="/" aria-label={s.nav_home}>
                <img
                  className="official-header-img"
                  src="/assets/aistudio/official_header_b626c0a2.png"
                  width={1024}
                  height={197}
                  alt="Kashi Yuva Mahotsav 2027 — AIU 40th Inter-University North Central Zone Youth Festival, Banaras Hindu University"
                />
              </a>
            )}
          </header>

          {!isOnline ? (
            <div className="offline-banner" role="status" aria-live="polite">
              <WifiOff size={16} aria-hidden="true" />
              <span>{s.offline_notice}</span>
            </div>
          ) : null}

          {showFallback ? (
            <div className="fallback-banner" role="status" aria-live="polite">
              <Info size={16} aria-hidden="true" />
              <span>
                {fallbackReason === 'unconfigured'
                  ? s.fallback_notice_unconfigured
                  : s.fallback_notice}
              </span>
            </div>
          ) : null}

          <main
            id="main-content"
            className={isMainTab ? 'content-container' : 'content-container content-container-subpage'}
            tabIndex={-1}
          >
            {children}
          </main>

          <footer className="desktop-skyline-footer" aria-label="Festival skyline footer">
            <img
              src="/assets/aistudio/official_footer_4e41f691.png"
              alt="Kashi Yuva Mahotsav 2027 — Varanasi Skyline"
              className="desktop-skyline-img"
              width={1024}
              height={160}
              loading="lazy"
            />
            <div className="desktop-skyline-rule" />
            <p className="desktop-skyline-credit">
              {s.app_name} • Banaras Hindu University • Association of Indian Universities
            </p>
          </footer>
          <div className="footer-copyright-bar desktop-only-footer">
            <button
              type="button"
              className="copyright-footer-btn"
              onClick={() => setShowCopyright(true)}
            >
              © Dean of Students, BHU
            </button>
            <div className="footer-aux-links">
              <a href="/privacy.html" className="text-link">
                {s.privacy_policy_title}
              </a>
              <button
                type="button"
                className="btn-link-inline text-link"
                onClick={() => setConsentModalOpen(true)}
              >
                {prefs.lang === 'hi' ? 'कुकी और कैश' : 'Cookie & Cache'}
              </button>
              <a href="/about" className="text-link">
                {s.tile_about}
              </a>
              <a href="/help" className="text-link">
                {s.nav_help}
              </a>
              <a href="/admin" className="text-link">
                {staff ? s.tile_admin : s.staff_login_link}
              </a>
            </div>
          </div>
        </div>
      </div>

      {isMainTab ? (
        <div className={navHidden ? 'site-dock-wrapper hidden' : 'site-dock-wrapper'}>
          <div className="mobile-dock-footer">
            <button
              type="button"
              className="copyright-footer-btn"
              onClick={() => setShowCopyright(true)}
            >
              © Dean of Students, BHU
            </button>
          </div>
          <nav className="site-dock" aria-label="Mobile navigation">
            {mainTabs.map((tab) => {
              const Icon = tab.Icon;
              const active = route.path === tab.path;
              return (
                <button
                  key={tab.path}
                  type="button"
                  className={active ? 'site-dock-btn active' : 'site-dock-btn'}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(tab.path)}
                >
                  <span className="nav-icon-pill">
                    <Icon size={20} aria-hidden="true" />
                    {tab.badge > 0 ? (
                      <span className="badge-dot" aria-label={`${tab.badge} unread`}>
                        {tab.badge}
                      </span>
                    ) : null}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : null}

      {showCopyright ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Copyright notice"
          onClick={() => setShowCopyright(false)}
        >
          <div className="modal-panel stack-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="m-0 font-display">© Dean of Students, BHU</h3>
            <p className="m-0 muted-text text-sm leading-relaxed">
              © 2026–2027 Office of the Dean of Students, Banaras Hindu University (BHU), Varanasi.
              Official portal for Kashi Yuva Mahotsav 2027 — AIU&apos;s 40th Inter-University North Central Zone Youth Festival.
            </p>
            <div className="footer-aux-links">
              <a href="/privacy.html" className="text-link">
                {s.privacy_policy_title}
              </a>
              <button
                type="button"
                className="btn-link-inline text-link"
                onClick={() => {
                  setShowCopyright(false);
                  setConsentModalOpen(true);
                }}
              >
                {prefs.lang === 'hi' ? 'कुकी और कैश' : 'Cookie & Cache'}
              </button>
              <a href="/about" className="text-link" onClick={() => setShowCopyright(false)}>
                {s.tile_about}
              </a>
              <a href="/admin" className="text-link" onClick={() => setShowCopyright(false)}>
                {staff ? s.tile_admin : s.staff_login_link}
              </a>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCopyright(false)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          className={`snackbar-toast snackbar-toast-${toast.variant}`}
          role="status"
          aria-live="polite"
        >
          {toast.message}
        </div>
      ) : null}

      {swUpdateReady ? (
        <div className="update-toast" role="status" aria-live="polite">
          <span>{s.update_available}</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={applySwUpdate}>
            <RefreshCw size={14} aria-hidden="true" />
            {s.reload_btn}
          </button>
        </div>
      ) : null}

      <InstallGuideModal />
      <ConsentBanner />
      <ConsentPreferencesModal />
    </>
  );
}
