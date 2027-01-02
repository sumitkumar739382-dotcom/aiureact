import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getStrings, type AppStrings } from '../i18n/strings';
import { showSavedEventReminder, syncSavedEventsToPush } from '../services/pushNotifications';
import { getEventStartTimestampMs } from '../utils/helpers';
import { dedupePoll, isTabActiveAndOnline, markPollFresh, serializeForCompare } from '../utils/polling';
import {
  clearStoredSession,
  fetchAllPublicData,
  fetchApprovedGalleryImages,
  fetchCurrentStaffProfile,
  fetchPublicNotices,
  getEffectiveDriveUrl,
  getValidAccessToken,
  isSessionExpiredByInactivity,
  isSupabaseConfigured,
  loadBundledData,
  readStoredSession,
  signOutStaff,
  touchSessionActivity,
  type PublicDataBundle,
  type StoredSession,
} from '../services/api';
import {
  clearAllOptionalCaches,
  clearPrefsStorage,
  getCacheStats,
  notifyServiceWorkerCacheMode,
  readDataSnapshot,
  readStoredConsent,
  writeDataSnapshot,
  writeStoredConsent,
  type CacheStats,
  type StorageConsent,
} from '../services/storageConsent';
import type {
  Contingent,
  DailyBite,
  EmergencyContact,
  FestivalEvent,
  GalleryItem,
  Language,
  ThemeMode,
  Notice,
  OfficialContent,
  StaffProfile,
  ToastState,
  ToastVariant,
  UserPrefs,
  Venue,
} from '../types';
import { normalizePath } from '../utils/helpers';

export interface ParsedRoute {
  path: string;
  parts: string[];
  search: string;
}

export interface PersistentFilters {
  eventSearch: string;
  eventCategory: string;
  eventDay: number;
  eventVenue: string;
  eventSavedOnly: boolean;
  noticeFilter: 'all' | 'general' | 'event' | 'alert';
  galleryDay: number;
  galleryEvent: string;
  committeeSearch: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PREFS_KEY = 'kym_2027_prefs';
const LOCKOUT_KEY = 'kym_2027_login_lockout';

function safeDecodeSegment(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function splitRouteTarget(raw: string): { path: string; search: string } {
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  const qIdx = cleaned.indexOf('?');
  if (qIdx === -1) {
    return { path: normalizePath(cleaned), search: '' };
  }
  const pathPart = cleaned.slice(0, qIdx);
  const searchPart = cleaned.slice(qIdx);
  return { path: normalizePath(pathPart), search: searchPart === '?' ? '' : searchPart };
}

function parseRoute(raw: string, explicitSearch?: string): ParsedRoute {
  const split = splitRouteTarget(raw);
  const search = explicitSearch !== undefined ? explicitSearch : split.search;
  const parts = split.path === '/' ? [] : split.path.slice(1).split('/').map(safeDecodeSegment);
  return { path: split.path, parts, search };
}

const SAVED_EVENTS_KEY = 'kym_2027_saved_events';

function readSavedEvents(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_EVENTS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    }
    // Migrate any previously stored bookmarks out of optional preferences storage
    const prefsRaw = localStorage.getItem(PREFS_KEY);
    if (!prefsRaw) return [];
    const parsedPrefs = JSON.parse(prefsRaw) as Partial<UserPrefs>;
    const migrated = Array.isArray(parsedPrefs.savedEventIds)
      ? parsedPrefs.savedEventIds.filter((id): id is string => typeof id === 'string')
      : [];
    if (migrated.length > 0) {
      localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return [];
  }
}

function writeSavedEvents(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function readPrefs(): UserPrefs {
  const savedEventIds = readSavedEvents();
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return { lang: 'en', theme: 'system', savedEventIds, readNoticeIds: [] };
    }
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    const theme: ThemeMode =
      parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
        ? parsed.theme
        : 'system';
    return {
      lang: 'en',
      theme,
      savedEventIds,
      readNoticeIds: Array.isArray(parsed.readNoticeIds)
        ? parsed.readNoticeIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return { lang: 'en', theme: 'system', savedEventIds, readNoticeIds: [] };
  }
}

export function getLockoutState(): { count: number; lockedUntil: number } {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { count: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as { count?: number; lockedUntil?: number };
    return { count: Number(parsed.count || 0), lockedUntil: Number(parsed.lockedUntil || 0) };
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

export function recordFailedLogin(): { count: number; lockedUntil: number } {
  const cur = getLockoutState();
  const count = cur.count + 1;
  const lockedUntil = count >= 5 ? Date.now() + 5 * 60 * 1000 : 0;
  const next = { count, lockedUntil };
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function resetLoginLockout(): void {
  try {
    localStorage.removeItem(LOCKOUT_KEY);
  } catch {
    // ignore
  }
}

export interface AppContextValue {
  route: ParsedRoute;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  goBack: (fallback?: string) => void;
  prefs: UserPrefs;
  s: AppStrings;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleSavedEvent: (eventId: string) => void;
  markNoticeRead: (noticeId: string) => void;
  markAllNoticesRead: () => void;
  events: FestivalEvent[];
  venues: Venue[];
  notices: Notice[];
  dailyBites: DailyBite[];
  contingents: Contingent[];
  emergencyContacts: EmergencyContact[];
  gallery: GalleryItem[];
  officialContent: OfficialContent;
  driveUrl: string;
  youtubeLiveUrl: string;
  setYoutubeLiveUrl: (url: string) => void;
  dataSource: 'supabase' | 'bundled';
  fallbackReason: '' | 'unconfigured' | 'offline';
  isOnline: boolean;
  refreshRemoteData: () => Promise<void>;
  refreshGallery: (force?: boolean, throwOnError?: boolean) => Promise<void>;
  staff: StaffProfile | null;
  accessToken: string | null;
  setStaffSession: (session: StoredSession | null, profile: StaffProfile | null) => void;
  logoutStaff: () => Promise<void>;
  toast: ToastState | null;
  showToast: (message: string, variant?: ToastVariant) => void;
  clearToast: () => void;
  // PWA
  isStandalone: boolean;
  isIos: boolean;
  canPromptInstall: boolean;
  installGuideOpen: boolean;
  setInstallGuideOpen: (open: boolean) => void;
  triggerInstallPrompt: () => Promise<void>;
  swUpdateReady: boolean;
  applySwUpdate: () => void;
  pushPromptNonce: number;
  handleStaffPortalTap: () => void;
  openAdminPanel: (opts?: { tab?: string; eventId?: string; editId?: string } | React.MouseEvent) => void;
  // Cookie & offline caching consent
  consent: StorageConsent | null;
  consentModalOpen: boolean;
  setConsentModalOpen: (open: boolean) => void;
  acceptAllConsent: () => Promise<void>;
  acceptEssentialConsent: () => Promise<void>;
  saveCustomConsent: (opts: { offlineCache: boolean; preferences: boolean }) => Promise<void>;
  clearOptionalCaches: () => Promise<void>;
  cacheStats: CacheStats;
  refreshCacheStats: () => Promise<void>;
  // Persistent filters across navigation (parity with module-level ui state in original pages)
  filters: PersistentFilters;
  setFilters: React.Dispatch<React.SetStateAction<PersistentFilters>>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initialBundled = useMemo(() => loadBundledData(), []);

  const [route, setRoute] = useState<ParsedRoute>(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#/')) {
      const split = splitRouteTarget(hash.slice(1));
      const full = `${split.path}${split.search}`;
      window.history.replaceState({}, '', full);
      return parseRoute(split.path, split.search);
    }
    return parseRoute(window.location.pathname, window.location.search);
  });

  const [prefs, setPrefs] = useState<UserPrefs>(readPrefs);
  const [events, setEvents] = useState<FestivalEvent[]>(initialBundled.events);
  const [venues, setVenues] = useState<Venue[]>(initialBundled.venues);
  const [notices, setNotices] = useState<Notice[]>(initialBundled.notices);
  const [dailyBites, setDailyBites] = useState<DailyBite[]>(initialBundled.dailyBites || []);
  const [contingents, setContingents] = useState<Contingent[]>(initialBundled.contingents);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>(
    initialBundled.emergencyContacts,
  );
  const [gallery, setGallery] = useState<GalleryItem[]>(initialBundled.gallery);
  const [officialContent, setOfficialContent] = useState<OfficialContent>(
    initialBundled.officialContent,
  );
  const [rawDriveUrl, setRawDriveUrl] = useState<string>(initialBundled.driveUploadUrl);
  const [youtubeLiveUrl, setYoutubeLiveUrl] = useState<string>(initialBundled.youtubeLiveUrl);
  const [dataSource, setDataSource] = useState<'supabase' | 'bundled'>('bundled');
  const [fallbackReason, setFallbackReason] = useState<'' | 'unconfigured' | 'offline'>(
    isSupabaseConfigured() ? '' : 'unconfigured',
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // PWA install & SW update state
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      nav.standalone === true
    );
  });
  const isIos = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }, []);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [pushPromptNonce, setPushPromptNonce] = useState(0);
  const swWaitingRef = useRef<ServiceWorker | null>(null);
  const swReloadTriggeredRef = useRef(false);
  const staffTapCountRef = useRef(0);
  const staffTapTimerRef = useRef<number | null>(null);

  const [consent, setConsent] = useState<StorageConsent | null>(() => readStoredConsent());
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [cacheStats, setCacheStats] = useState<CacheStats>({
    entries: 0,
    approxBytes: 0,
    hasSw: false,
    snapshotUpdatedAt: null,
  });

  const [filters, setFilters] = useState<PersistentFilters>({
    eventSearch: '',
    eventCategory: 'All',
    eventDay: 0,
    eventVenue: '',
    eventSavedOnly: false,
    noticeFilter: 'all',
    galleryDay: 0,
    galleryEvent: '',
    committeeSearch: '',
  });

  const s = useMemo(() => getStrings(prefs.lang), [prefs.lang]);

  useEffect(() => {
    document.documentElement.lang = prefs.lang;
  }, [prefs.lang]);

  const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, variant, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const persistPrefs = useCallback(
    (next: UserPrefs) => {
      setPrefs(next);
      // Saved events (My Schedule) are strictly necessary and always persisted
      writeSavedEvents(next.savedEventIds);
      // Optional preferences (read notices) are stored only when not opted out
      if (consent?.preferences !== false) {
        try {
          localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({ lang: next.lang, theme: next.theme ?? 'system', readNoticeIds: next.readNoticeIds }),
          );
        } catch {
          // ignore
        }
      }
    },
    [consent],
  );

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    const split = splitRouteTarget(to);
    const full = `${split.path}${split.search}`;
    if (`${window.location.pathname}${window.location.search}` !== full) {
      if (opts?.replace) window.history.replaceState({}, '', full);
      else window.history.pushState({}, '', full);
    }
    setRoute(parseRoute(split.path, split.search));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleStaffPortalTap = useCallback(() => {
    staffTapCountRef.current += 1;
    if (staffTapTimerRef.current) {
      window.clearTimeout(staffTapTimerRef.current);
    }
    if (staffTapCountRef.current >= 5) {
      staffTapCountRef.current = 0;
      staffTapTimerRef.current = null;
      navigate('/staff-login');
      return;
    }
    staffTapTimerRef.current = window.setTimeout(() => {
      staffTapCountRef.current = 0;
      staffTapTimerRef.current = null;
    }, 2500);
  }, [navigate]);

  const openAdminPanel = useCallback(
    (opts?: { tab?: string; eventId?: string; editId?: string } | React.MouseEvent) => {
      if (!opts || 'nativeEvent' in opts || (!opts.tab && !opts.eventId && !opts.editId)) {
        navigate('/admin');
        return;
      }
      const params = new URLSearchParams();
      if (opts.tab) params.set('tab', opts.tab);
      if (opts.eventId) params.set('event', opts.eventId);
      if (opts.editId) params.set('edit', opts.editId);
      navigate(`/admin?${params.toString()}`);
    },
    [navigate],
  );

  const goBack = useCallback(
    (fallback = '/') => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        navigate(fallback, { replace: true });
      }
    },
    [navigate],
  );

  // Listen to popstate & SPA internal link clicks
  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute(window.location.pathname, window.location.search));
    };
    const onLinkClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute('download') || anchor.getAttribute('target') === '_blank') return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Leave static files (.html, .pdf, etc.) to the browser
      if (/\.[a-z0-9]+$/i.test(url.pathname)) return;
      e.preventDefault();
      navigate(`${url.pathname}${url.search}`);
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', onLinkClick);
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('click', onLinkClick);
    };
  }, [navigate]);

  // Online/offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // PWA install prompt & Service Worker registration + update toast
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    let onControllerChange: (() => void) | null = null;
    let swUpdateTimer: number | null = null;
    let onSwVisibility: (() => void) | null = null;
    let disposed = false;
    if ('serviceWorker' in navigator) {
      if (import.meta.env.DEV) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
          .catch(() => {});
        if ('caches' in window) {
          window.caches
            .keys()
            .then((names) =>
              Promise.all(
                names.filter((n) => n.startsWith('kym-2027-')).map((n) => window.caches.delete(n)),
              ),
            )
            .catch(() => {});
        }
      } else {
        const cacheAllowed = consent?.offlineCache === true;
        const hadController = Boolean(navigator.serviceWorker.controller);
        const AUTO_RELOAD_KEY = 'kym_2027_sw_reloaded_at';
        const AUTO_RELOAD_COOLDOWN_MS = 15_000;
        const isFormRoute = () =>
          /^\/(admin|staff-login|help|lost-found)(?:\/|$)/.test(window.location.pathname);

        const reloadOnceSilently = () => {
          if (swReloadTriggeredRef.current || isFormRoute()) return;
          try {
            const last = Number(window.sessionStorage.getItem(AUTO_RELOAD_KEY) || '0');
            if (last && Date.now() - last < AUTO_RELOAD_COOLDOWN_MS) return;
            window.sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()));
          } catch {
            // ignore storage errors
          }
          swReloadTriggeredRef.current = true;
          window.location.reload();
        };

        const activateWaitingSilently = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.postMessage({ type: 'SET_CACHE_ENABLED', enabled: cacheAllowed });
          worker.postMessage({ type: 'SKIP_WAITING' });
        };

        onControllerChange = () => {
          notifyServiceWorkerCacheMode(cacheAllowed);
          if (hadController) {
            reloadOnceSilently();
          }
        };
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
        navigator.serviceWorker
          .register('/sw.js')
          .then((reg) => {
            notifyServiceWorkerCacheMode(cacheAllowed);
            reg.active?.postMessage({ type: 'SET_CACHE_ENABLED', enabled: cacheAllowed });
            if (reg.waiting) {
              swWaitingRef.current = reg.waiting;
              activateWaitingSilently(reg.waiting);
            }
            reg.installing?.postMessage({ type: 'SET_CACHE_ENABLED', enabled: cacheAllowed });
            reg.addEventListener('updatefound', () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.postMessage({ type: 'SET_CACHE_ENABLED', enabled: cacheAllowed });
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  swWaitingRef.current = installing;
                  activateWaitingSilently(installing);
                }
              });
            });
            // Trigger a quiet background check for a newer SW on load, every 2 min, and on tab focus
            const checkForSwUpdate = () => {
              if (document.visibilityState === 'visible' && navigator.onLine !== false) {
                void reg.update().catch(() => {});
              }
            };
            checkForSwUpdate();
            if (!disposed) {
              swUpdateTimer = window.setInterval(checkForSwUpdate, 120_000);
              onSwVisibility = checkForSwUpdate;
              document.addEventListener('visibilitychange', onSwVisibility);
            }
          })
          .catch(() => {
            // ignore SW registration failures in unsupported contexts
          });
      }
    }

    return () => {
      disposed = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (swUpdateTimer !== null) {
        window.clearInterval(swUpdateTimer);
      }
      if (onSwVisibility) {
        document.removeEventListener('visibilitychange', onSwVisibility);
      }
      if (onControllerChange && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, [consent?.offlineCache]);

  // Silent background SW updates never show a reload prompt.

  useEffect(() => {
    if (!events.length || !prefs.savedEventIds.length) return;
    const REMINDED_KEY = 'kym_2027_reminded_events';
    const REMIND_WINDOW_MS = 30 * 60 * 1000;

    const readReminded = (): Set<string> => {
      try {
        const raw = window.localStorage.getItem(REMINDED_KEY);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
      } catch {
        return new Set();
      }
    };

    const writeReminded = (set: Set<string>) => {
      try {
        window.localStorage.setItem(REMINDED_KEY, JSON.stringify(Array.from(set).slice(-100)));
      } catch {
        // ignore storage errors
      }
    };

    const checkReminders = () => {
      const now = Date.now();
      const savedSet = new Set(prefs.savedEventIds);
      const venueMap = new Map(venues.map((v) => [v.id, v.name]));
      const reminded = readReminded();
      let changed = false;

      for (const ev of events) {
        if (!savedSet.has(ev.id)) continue;
        const startMs = getEventStartTimestampMs(ev);
        if (startMs == null) continue;
        const diffMs = startMs - now;
        if (diffMs <= 0 || diffMs > REMIND_WINDOW_MS) continue;

        const key = `${ev.id}@${startMs}`;
        if (reminded.has(key)) continue;

        reminded.add(key);
        changed = true;
        const minsLeft = Math.max(1, Math.round(diffMs / 60000));
        const venueName = venueMap.get(ev.venueId) || '';
        showToast(
          `${ev.title} starts in ${minsLeft} min${venueName ? ` at ${venueName}` : ''}.`,
          'info',
        );
        void showSavedEventReminder(ev, venueName, minsLeft);
      }

      if (changed) {
        writeReminded(reminded);
      }
    };

    checkReminders();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') checkReminders();
    }, 30 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkReminders();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [events, venues, prefs.savedEventIds, showToast]);

  useEffect(() => {
    void syncSavedEventsToPush(prefs.savedEventIds);
  }, [prefs.savedEventIds]);

  const triggerInstallPrompt = useCallback(async () => {
    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredInstallPrompt(null);
          setIsStandalone(true);
        }
        return;
      } catch {
        // fall through to guide modal
      }
    }
    setInstallGuideOpen(true);
  }, [deferredInstallPrompt]);

  const applySwUpdate = useCallback(() => {
    const waiting = swWaitingRef.current;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  }, []);

  const refreshCacheStats = useCallback(async () => {
    const next = await getCacheStats();
    setCacheStats(next);
  }, []);

  const lastSliceHashesRef = useRef<Record<string, string>>({});

  const officialVenueIds = useMemo(
    () => new Set(initialBundled.venues.map((v) => v.id)),
    [initialBundled.venues],
  );

  const applyPublicBundle = useCallback(
    (bundle: PublicDataBundle) => {
      const hashes = lastSliceHashesRef.current;
      const setIfChanged = <T,>(key: string, value: T, setter: (v: T) => void) => {
        const nextHash = serializeForCompare(value);
        if (nextHash && hashes[key] === nextHash) return;
        if (nextHash) hashes[key] = nextHash;
        setter(value);
      };

      const approvedGallery = bundle.gallery.filter((g) => g.status !== 'pending');
      const activeVenues = bundle.venues.filter((v) => officialVenueIds.has(v.id));
      setIfChanged('events', bundle.events, setEvents);
      setIfChanged('venues', activeVenues.length > 0 ? activeVenues : initialBundled.venues, setVenues);
      setIfChanged('notices', bundle.notices, setNotices);
      setIfChanged('dailyBites', bundle.dailyBites || [], setDailyBites);
      setIfChanged('contingents', bundle.contingents, setContingents);
      setIfChanged('contacts', bundle.emergencyContacts, setEmergencyContacts);
      setIfChanged('gallery', approvedGallery, setGallery);
      setIfChanged('officialContent', bundle.officialContent, setOfficialContent);
      setIfChanged('driveUrl', bundle.driveUploadUrl, setRawDriveUrl);
      setIfChanged('youtubeLiveUrl', bundle.youtubeLiveUrl || '', setYoutubeLiveUrl);
      setDataSource((prev) => (prev === bundle.source ? prev : bundle.source));
      setFallbackReason((prev) => {
        const next = bundle.source === 'supabase' ? '' : 'offline';
        return prev === next ? prev : next;
      });
    },
    [initialBundled.venues, officialVenueIds],
  );

  const refreshRemoteData = useCallback(async (force = false) => {
    if (!isSupabaseConfigured()) {
      setDataSource('bundled');
      setFallbackReason('unconfigured');
      return;
    }
    try {
      const bundle = await dedupePoll(
        'public-bundle',
        () => fetchAllPublicData(),
        { minIntervalMs: 10_000, force },
      );
      if (!bundle) return;
      applyPublicBundle(bundle);
      if (bundle.source === 'supabase') {
        markPollFresh('approved-gallery');
        markPollFresh('public-notices');
        writeDataSnapshot(bundle);
        void refreshCacheStats();
      }
    } catch {
      const cached = readDataSnapshot<PublicDataBundle>();
      if (cached) {
        applyPublicBundle(cached.data);
      } else {
        setDataSource('bundled');
        setFallbackReason('offline');
      }
    }
  }, [applyPublicBundle, refreshCacheStats]);

  const refreshNotices = useCallback(async (force = false) => {
    if (!isSupabaseConfigured()) return;
    try {
      const rows = await dedupePoll(
        'public-notices',
        () => fetchPublicNotices(),
        { minIntervalMs: 10_000, force },
      );
      if (!rows) return;
      const nextHash = serializeForCompare(rows);
      if (nextHash && lastSliceHashesRef.current.notices === nextHash) return;
      if (nextHash) lastSliceHashesRef.current.notices = nextHash;
      setNotices(rows);
    } catch {
      // Keep last known notices on transient errors
    }
  }, []);

  const refreshGallery = useCallback(async (force = false, throwOnError = false) => {
    if (!isSupabaseConfigured()) return;
    try {
      const approved = await dedupePoll(
        'approved-gallery',
        () => fetchApprovedGalleryImages(),
        { minIntervalMs: 15_000, force },
      );
      if (!approved) return;
      const clean = approved.filter((g) => g.status !== 'pending');
      const nextHash = serializeForCompare(clean);
      if (nextHash && lastSliceHashesRef.current.gallery === nextHash) return;
      if (nextHash) lastSliceHashesRef.current.gallery = nextHash;
      setGallery(clean);
    } catch (err) {
      if (throwOnError) throw err;
    }
  }, []);

  // Hydrate immediately from consented TTL snapshot cache, then revalidate in background
  useEffect(() => {
    if (isSupabaseConfigured()) {
      const cached = readDataSnapshot<PublicDataBundle>();
      if (cached) {
        applyPublicBundle(cached.data);
      }
    }
    void refreshRemoteData(true);
    void refreshCacheStats();
  }, [applyPublicBundle, refreshRemoteData, refreshCacheStats]);

  // Poll public notices every 60 seconds and when the tab becomes visible again (skip when hidden or offline).
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (isTabActiveAndOnline()) {
        void refreshNotices();
      }
    }, 60_000);
    const onVisibilityChange = () => {
      if (isTabActiveAndOnline()) {
        void refreshNotices();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshNotices]);

  const applyConsent = useCallback(
    async (next: StorageConsent) => {
      writeStoredConsent(next);
      setConsent(next);
      setConsentModalOpen(false);
      writeSavedEvents(prefs.savedEventIds);
      if (next.preferences) {
        try {
          localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({ lang: prefs.lang, theme: prefs.theme ?? 'system', readNoticeIds: prefs.readNoticeIds }),
          );
        } catch {
          // ignore
        }
      } else {
        clearPrefsStorage();
      }
      if (next.offlineCache) {
        notifyServiceWorkerCacheMode(true);
        await refreshRemoteData();
      } else {
        notifyServiceWorkerCacheMode(false);
        await clearAllOptionalCaches({ clearPreferences: !next.preferences });
      }
      await refreshCacheStats();
    },
    [prefs, refreshRemoteData, refreshCacheStats],
  );

  const acceptAllConsent = useCallback(async () => {
    await applyConsent({
      version: 1,
      status: 'accepted',
      essential: true,
      offlineCache: true,
      preferences: true,
      updatedAt: new Date().toISOString(),
    });
  }, [applyConsent]);

  const acceptEssentialConsent = useCallback(async () => {
    await applyConsent({
      version: 1,
      status: 'essential',
      essential: true,
      offlineCache: false,
      preferences: false,
      updatedAt: new Date().toISOString(),
    });
  }, [applyConsent]);

  const saveCustomConsent = useCallback(
    async (opts: { offlineCache: boolean; preferences: boolean }) => {
      const status =
        opts.offlineCache && opts.preferences
          ? 'accepted'
          : !opts.offlineCache && !opts.preferences
            ? 'essential'
            : 'custom';
      await applyConsent({
        version: 1,
        status,
        essential: true,
        offlineCache: opts.offlineCache,
        preferences: opts.preferences,
        updatedAt: new Date().toISOString(),
      });
    },
    [applyConsent],
  );

  const clearOptionalCaches = useCallback(async () => {
    await clearAllOptionalCaches();
    await refreshCacheStats();
    showToast('Cached data cleared.', 'success');
  }, [refreshCacheStats, showToast]);

  // Restore staff session (auto-refreshing expired JWT if refresh token exists) & enforce 12-hour inactivity auto-logout
  useEffect(() => {
    const stored = readStoredSession();
    if (!stored) return;
    if (Date.now() - Number(stored.lastActivityAt || 0) > 12 * 60 * 60 * 1000) {
      clearStoredSession();
      return;
    }
    if (!isSupabaseConfigured()) return;
    touchSessionActivity();
    getValidAccessToken()
      .then((validToken) => {
        if (!validToken) {
          clearStoredSession();
          return;
        }
        return fetchCurrentStaffProfile(validToken, stored.userId).then((profile) => {
          if (profile && !profile.disabled) {
            setAccessToken(validToken);
            setStaff(profile);
          } else {
            clearStoredSession();
          }
        });
      })
      .catch(() => {
        clearStoredSession();
      });
  }, []);

  useEffect(() => {
    if (!staff || !accessToken) return;
    const onActivity = () => touchSessionActivity();
    const interval = window.setInterval(() => {
      const cur = readStoredSession();
      if (!cur || isSessionExpiredByInactivity(cur)) {
        signOutStaff(accessToken).finally(() => {
          setAccessToken(null);
          setStaff(null);
          showToast('Session expired after inactivity. Please sign in again.', 'warning');
        });
      }
    }, 60 * 1000);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [staff, accessToken, showToast]);

  const setStaffSession = useCallback((session: StoredSession | null, profile: StaffProfile | null) => {
    if (!session || !profile) {
      clearStoredSession();
      setAccessToken(null);
      setStaff(null);
      return;
    }
    setAccessToken(session.accessToken);
    setStaff(profile);
  }, []);

  const logoutStaff = useCallback(async () => {
    await signOutStaff(accessToken || undefined);
    setAccessToken(null);
    setStaff(null);
  }, [accessToken]);

  const setLanguage = useCallback(
    (_lang: Language) => {
      persistPrefs({ ...prefs, lang: 'en' });
    },
    [prefs, persistPrefs],
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      persistPrefs({ ...prefs, theme });
    },
    [prefs, persistPrefs],
  );

  useEffect(() => {
    const mode: ThemeMode = prefs.theme ?? 'system';
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode;
      document.documentElement.setAttribute('data-theme', resolved);
      const themeMeta = document.head.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', resolved === 'dark' ? '#120d0e' : '#80181b');
      }
    };
    apply();
    if (mode !== 'system') return;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [prefs.theme]);

  const toggleSavedEvent = useCallback(
    (eventId: string) => {
      const exists = prefs.savedEventIds.includes(eventId);
      const nextIds = exists
        ? prefs.savedEventIds.filter((id) => id !== eventId)
        : [...prefs.savedEventIds, eventId];
      persistPrefs({ ...prefs, savedEventIds: nextIds });
      showToast(exists ? s.removed_from_schedule : s.saved_in_schedule, 'success');
      if (!exists) {
        setPushPromptNonce((n) => n + 1);
      }
    },
    [prefs, persistPrefs, showToast, s],
  );

  const markNoticeRead = useCallback(
    (noticeId: string) => {
      if (prefs.readNoticeIds.includes(noticeId)) return;
      persistPrefs({ ...prefs, readNoticeIds: [...prefs.readNoticeIds, noticeId] });
    },
    [prefs, persistPrefs],
  );

  const markAllNoticesRead = useCallback(() => {
    const allIds = notices.map((n) => n.id);
    persistPrefs({ ...prefs, readNoticeIds: Array.from(new Set([...prefs.readNoticeIds, ...allIds])) });
  }, [notices, prefs, persistPrefs]);

  const driveUrl = useMemo(() => getEffectiveDriveUrl(rawDriveUrl), [rawDriveUrl]);

  const value: AppContextValue = useMemo(
    () => ({
      route,
      navigate,
      goBack,
      prefs,
      s,
      setLanguage,
      setTheme,
      toggleSavedEvent,
      markNoticeRead,
      markAllNoticesRead,
      events,
      venues,
      notices,
      dailyBites,
      contingents,
      emergencyContacts,
      gallery,
      officialContent,
      driveUrl,
      youtubeLiveUrl,
      setYoutubeLiveUrl,
      dataSource,
      fallbackReason,
      isOnline,
      refreshRemoteData,
      refreshGallery,
      staff,
      accessToken,
      setStaffSession,
      logoutStaff,
      toast,
      showToast,
      clearToast,
      isStandalone,
      isIos,
      canPromptInstall: Boolean(deferredInstallPrompt),
      installGuideOpen,
      setInstallGuideOpen,
      triggerInstallPrompt,
      swUpdateReady,
      applySwUpdate,
      pushPromptNonce,
      handleStaffPortalTap,
      openAdminPanel,
      consent,
      consentModalOpen,
      setConsentModalOpen,
      acceptAllConsent,
      acceptEssentialConsent,
      saveCustomConsent,
      clearOptionalCaches,
      cacheStats,
      refreshCacheStats,
      filters,
      setFilters,
    }),
    [
      route,
      navigate,
      goBack,
      prefs,
      s,
      setLanguage,
      setTheme,
      toggleSavedEvent,
      markNoticeRead,
      markAllNoticesRead,
      events,
      venues,
      notices,
      dailyBites,
      contingents,
      emergencyContacts,
      gallery,
      officialContent,
      driveUrl,
      youtubeLiveUrl,
      dataSource,
      fallbackReason,
      isOnline,
      refreshRemoteData,
      refreshGallery,
      staff,
      accessToken,
      setStaffSession,
      logoutStaff,
      toast,
      showToast,
      clearToast,
      isStandalone,
      isIos,
      deferredInstallPrompt,
      installGuideOpen,
      triggerInstallPrompt,
      swUpdateReady,
      applySwUpdate,
      pushPromptNonce,
      handleStaffPortalTap,
      openAdminPanel,
      consent,
      consentModalOpen,
      acceptAllConsent,
      acceptEssentialConsent,
      saveCustomConsent,
      clearOptionalCaches,
      cacheStats,
      refreshCacheStats,
      filters,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
