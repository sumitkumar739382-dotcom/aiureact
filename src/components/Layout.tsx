import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Bug,
  Building2,
  Calendar,
  ChevronDown,
  Compass,
  HelpCircle,
  Home,
  Images,
  Info,
  Megaphone,
  Package,
  Settings,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchOrIncrementSiteVisits } from '../services/api';
import { getActiveNavId, safeMailtoHref, safeTelHref } from '../utils/helpers';
import { BugReportModal } from './BugReportModal';
import { ColorSplashBackground } from './ColorSplashBackground';
import { ConsentBanner, ConsentPreferencesModal } from './ConsentBanner';
import { OfflineSyncPanel } from './OfflineSyncPanel';
import { NotificationPrompt } from './NotificationPrompt';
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
    officialContent,
    notices,
    prefs,
    isOnline,
    dataSource,
    fallbackReason,
    toast,
    setConsentModalOpen,
    handleStaffPortalTap,
  } = useApp();

  const [navHidden, setNavHidden] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [visitCount, setVisitCount] = useState<number | null>(null);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [footerOpen, setFooterOpen] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  );
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setFooterOpen(e.matches);
    setFooterOpen(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchOrIncrementSiteVisits().then((count) => {
      if (active && count !== null) {
        setVisitCount(count);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isHome = route.path === '/';
  const isMainTab = MAIN_TAB_PATHS.has(route.path);
  const activeNavId = getActiveNavId(route.path);
  const readSet = new Set(prefs.readNoticeIds);
  const unreadCount = notices.filter((n) => !readSet.has(n.id)).length;

  const mainTabs = [
    { id: 'home', path: '/', label: s.nav_home, Icon: Home, badge: 0 },
    { id: 'events', path: '/events', label: s.nav_events, Icon: Calendar, badge: 0 },
    { id: 'venues', path: '/venues', label: s.nav_venues, Icon: Compass, badge: 0 },
    { id: 'notices', path: '/notices', label: s.nav_notices, Icon: Megaphone, badge: unreadCount },
    { id: 'help', path: '/help', label: s.nav_help, Icon: HelpCircle, badge: 0 },
  ];

  const secondarySidebarItems = [
    { id: 'gallery', path: '/gallery', label: s.nav_gallery, Icon: Images },
    { id: 'lost-found', path: '/lost-found', label: s.nav_lost_found, Icon: Package },
    { id: 'accommodation', path: '/accommodation', label: s.tile_accommodation, Icon: Building2 },
    { id: 'schedule', path: '/schedule', label: s.tile_schedule, Icon: BookmarkCheck },
    { id: 'settings', path: '/settings', label: s.nav_settings, Icon: Settings },
  ];

  const showFallback =
    isOnline && dataSource !== 'supabase' && shouldShowFallbackBanner(route.path);

  useEffect(() => {
    setNavHidden(false);
    setRailCollapsed(false);
    lastScrollY.current = window.scrollY || 0;
  }, [route.path]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const collapseAt = 72;
    const expandAt = 24;
    let rafId = 0;

    const updateRail = () => {
      rafId = 0;
      if (!mq.matches) {
        setRailCollapsed(false);
        return;
      }
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setRailCollapsed((prev) => {
        if (!prev && y > collapseAt) return true;
        if (prev && y < expandAt) return false;
        return prev;
      });
    };

    const onScrollOrResize = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateRail);
      }
    };

    updateRail();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    mq.addEventListener('change', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      mq.removeEventListener('change', onScrollOrResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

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
      <ColorSplashBackground />
      <div className="status-bar-scrim" aria-hidden="true" />
      <a href="#main-content" className="skip-link">
        {s.skip_to_content}
      </a>

      <div className="app-shell">
        <nav
          className={railCollapsed ? 'nav-rail nav-rail-collapsed' : 'nav-rail'}
          aria-label="Primary navigation"
        >
          <a
            href="/"
            className="nav-rail-brand-link"
            aria-label={s.app_name}
            data-tooltip={s.app_name}
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
          >
            <img
              src="/images/launcher_emblem.jpg"
              alt={s.app_name}
              className="nav-rail-brand nav-rail-logo-img"
              width={44}
              height={44}
            />
          </a>
          {mainTabs.map((tab) => {
            const Icon = tab.Icon;
            const active = activeNavId === tab.id;
            const ariaLabel = tab.badge > 0 ? `${tab.label} (${tab.badge} unread)` : tab.label;
            return (
              <a
                key={tab.path}
                href={tab.path}
                className={active ? 'nav-rail-item active' : 'nav-rail-item'}
                aria-current={active ? 'page' : undefined}
                aria-label={ariaLabel}
                data-tooltip={tab.label}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(tab.path);
                }}
              >
                <span className="nav-rail-icon">
                  <Icon size={20} aria-hidden="true" />
                  {tab.badge > 0 ? (
                    <span className="badge-dot" aria-label={`${tab.badge} unread`}>
                      {tab.badge}
                    </span>
                  ) : null}
                </span>
                <span className="nav-rail-label">{tab.label}</span>
              </a>
            );
          })}

          <div className="nav-rail-divider" role="separator" aria-hidden="true" />

          {secondarySidebarItems.map((item) => {
            const Icon = item.Icon;
            const active = activeNavId === item.id;
            return (
              <a
                key={item.path}
                href={item.path}
                className={active ? 'nav-rail-item active' : 'nav-rail-item'}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                data-tooltip={item.label}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
              >
                <span className="nav-rail-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="nav-rail-label">{item.label}</span>
              </a>
            );
          })}

        </nav>

        <div className="main-column">
          <header
            id="site-header"
            className={isHome ? 'official-page-header official-page-header-home' : 'official-page-header'}
          >
            {isHome ? (
              <picture className="official-header-picture">
                <source media="(min-width: 768px)" srcSet="/images/banner-desktop.webp" />
                <img
                  className="official-header-home"
                  src="/images/banner-mobile.webp"
                  width={1200}
                  height={800}
                  fetchPriority="high"
                  alt="Kashi Yuva Mahotsav 2027 — AIU 40th Inter-University North Central Zone Youth Festival, Banaras Hindu University"
                />
              </picture>
            ) : (
              <a
                href="/"
                className="official-header-slim-wrap"
                aria-label={s.nav_home}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
              >
                <img
                  className="official-header-slim"
                  src="/images/official_header.png"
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

          <main id="main-content" className="page-content" tabIndex={-1}>
            <OfflineSyncPanel scope="public" compactWhenEmpty />
            {children}
          </main>

          <footer id="site-footer" className="site-footer" aria-label="Festival footer">
            <div className="footer-container">
              <div className="footer-main-grid">
                <div className="footer-brand-col">
                  <div className="footer-brand-row">
                    <div className="footer-brand-logo-wrap">
                      <img
                        src="/images/launcher_emblem.jpg"
                        alt="Kashi Yuva Mahotsav 2027"
                        className="footer-brand-logo"
                        width={40}
                        height={40}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div>
                      <div className="footer-brand-title">Kashi Yuva Mahotsav 2027</div>
                      <p className="footer-brand-tagline">
                        AIU 40th North Central Zone Youth Festival · 6–10 Jan 2027
                      </p>
                    </div>
                  </div>
                  <p className="footer-brand-desc">
                    Hosted by the Office of the Dean of Students, Banaras Hindu University, Varanasi — celebrating music, dance, theatre, literary, and fine arts.
                  </p>
                  <div className="footer-social-links">
                    <a
                      href="https://www.bhu.ac.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-inline-link"
                    >
                      BHU Official
                    </a>
                    <span aria-hidden="true">·</span>
                    <a
                      href="/assets/aistudio/Kashi_compressed_6a31b784.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="footer-inline-link"
                    >
                      Official Brochure
                    </a>
                    <span aria-hidden="true">·</span>
                    <a
                      href="/about"
                      className="footer-inline-link"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('/about');
                      }}
                    >
                      About AIU &amp; BHU
                    </a>
                  </div>
                </div>

                <nav className="footer-links-col" aria-label="Festival Hub">
                  <details
                    className="footer-group-details"
                    open={footerOpen}
                    onToggle={(e) => setFooterOpen((e.currentTarget as HTMLDetailsElement).open)}
                  >
                    <summary className="footer-group-summary footer-col-heading">
                      <span>Festival Hub</span>
                      <ChevronDown size={15} className="footer-group-chevron" aria-hidden="true" />
                    </summary>
                    <ul className="footer-hub-list">
                      <li>
                        <a
                          href="/committee"
                          className="footer-hub-link"
                          onClick={(e) => {
                            e.preventDefault();
                            navigate('/committee');
                          }}
                        >
                          Organizing Committee
                        </a>
                      </li>
                      <li>
                        <a
                          href="/gallery"
                          className="footer-hub-link"
                          onClick={(e) => {
                            e.preventDefault();
                            navigate('/gallery');
                          }}
                        >
                          {s.nav_gallery}
                        </a>
                      </li>
                      <li>
                        <a
                          href="/help"
                          className="footer-hub-link"
                          onClick={(e) => {
                            e.preventDefault();
                            navigate('/help');
                          }}
                        >
                          {s.nav_help} &amp; Emergency
                        </a>
                      </li>
                    </ul>
                  </details>
                </nav>

                <div className="footer-venue-col">
                  <h3 className="footer-col-heading">Helpline</h3>
                  <div className="footer-contact-block">
                    <p className="footer-contact-line">
                      Email:{' '}
                      <a
                        href={safeMailtoHref('youthfest@bhu.ac.in', 'Kashi Yuva Mahotsav 2027')}
                        className="footer-hub-link"
                      >
                        youthfest@bhu.ac.in
                      </a>
                    </p>
                    {(() => {
                      const phoneContacts = (officialContent?.contacts || [])
                        .filter((c) => c.phone && safeTelHref(c.phone))
                        .slice(0, 2);
                      if (phoneContacts.length === 0) return null;
                      return (
                        <div className="footer-helpline-group">
                          {phoneContacts.map((c) => (
                            <p key={c.name + c.phone} className="footer-contact-line">
                              <a href={safeTelHref(c.phone)} className="footer-hub-link">
                                {c.name} ({c.phone})
                              </a>
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                    <button
                      type="button"
                      className="footer-bug-btn"
                      onClick={() => setBugModalOpen(true)}
                    >
                      <Bug size={13} aria-hidden="true" />
                      <span>Report a Bug</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="footer-bottom-bar">
                <p className="footer-credit" onClick={handleStaffPortalTap}>
                  © 2027 Office of the Dean of Students, Banaras Hindu University, Varanasi · Kashi Yuva Mahotsav 2027
                </p>
                <div className="footer-legal-links">
                  <a
                    href="/privacy"
                    className="footer-legal-link"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/privacy');
                    }}
                  >
                    {s.privacy_policy_title}
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href="/rules-info"
                    className="footer-legal-link"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/rules-info');
                    }}
                  >
                    Rules &amp; Info
                  </a>
                  <span aria-hidden="true">·</span>
                  <a href="/developers.html" className="footer-legal-link">
                    Developers
                  </a>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="footer-legal-link"
                    onClick={() => setConsentModalOpen(true)}
                  >
                    Cookie &amp; Cache
                  </button>
                </div>
              </div>

              {visitCount !== null ? (
                <p
                  className="footer-visitor-count"
                  aria-label={`Total visitors: ${visitCount.toLocaleString('en-IN')}`}
                >
                  {`Total visits: ${visitCount.toLocaleString('en-IN')}`}
                </p>
              ) : null}
            </div>
          </footer>
        </div>
      </div>

      <nav
        id="bottom-dock"
        className={navHidden ? 'bottom-dock dock-hidden' : 'bottom-dock'}
        aria-label="Mobile navigation"
      >
        {mainTabs.map((tab) => {
          const Icon = tab.Icon;
          const active = activeNavId === tab.id;
          return (
            <a
              key={tab.path}
              href={tab.path}
              className={active ? 'bottom-dock-item active' : 'bottom-dock-item'}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(tab.path);
              }}
            >
              <span className="bottom-dock-icon">
                <Icon size={20} aria-hidden="true" />
                {tab.badge > 0 ? (
                  <span className="badge-dot" aria-label={`${tab.badge} unread`}>
                    {tab.badge}
                  </span>
                ) : null}
              </span>
              <span className="bottom-dock-label">{tab.label}</span>
            </a>
          );
        })}
      </nav>

      {toast ? (
        <div
          className={`toast toast-${toast.variant}`}
          role="status"
          aria-live="polite"
        >
          {toast.message}
        </div>
      ) : null}

      <InstallGuideModal />
      <ConsentBanner />
      <NotificationPrompt />
      <ConsentPreferencesModal />
      <BugReportModal
        open={bugModalOpen}
        onClose={() => setBugModalOpen(false)}
        currentPath={route.path}
      />
    </>
  );
}
