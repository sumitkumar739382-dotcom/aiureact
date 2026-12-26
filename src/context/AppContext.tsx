import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import rawFestData from '../data/official_fest_data.json';
import rawOfficialContent from '../data/aiu_unifest_content.json';
import { getStrings, type AppStrings } from '../i18n/strings';
import type {
  Contingent,
  EmergencyContact,
  FestivalEvent,
  GalleryItem,
  Language,
  Notice,
  OfficialContent,
  PerformerEntry,
  StaffProfile,
  ToastState,
  ToastVariant,
  UserPrefs,
  Venue,
} from '../types';
import { normalizePath, sortEvents } from '../utils/helpers';

const PREFS_KEY = 'kym_prefs_v1';
const LOCKOUT_KEY = 'kym_staff_lockout_v1';
const SESSION_KEY = 'kym_staff_session_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
export const TURNSTILE_SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
export const INTERNAL_EMAIL_DOMAIN = 'aiuBHU.internal';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getLostFoundEndpoint(): string {
  return SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/submit-lost-found` : '';
}

const defaultPrefs: UserPrefs = {
  lang: 'en',
  savedEventIds: [],
  readNoticeIds: [],
  myContingentId: '',
};

function loadPrefs(): UserPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...defaultPrefs };
    const p = JSON.parse(raw);
    return {
      lang: p.lang === 'hi' ? 'hi' : 'en',
      savedEventIds: Array.isArray(p.savedEventIds) ? p.savedEventIds.map(String) : [],
      readNoticeIds: Array.isArray(p.readNoticeIds) ? p.readNoticeIds.map(String) : [],
      myContingentId: typeof p.myContingentId === 'string' ? p.myContingentId : '',
    };
  } catch {
    return { ...defaultPrefs };
  }
}

function savePrefs(prefs: UserPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export interface LockoutState {
  attempts: number;
  lockedUntil: number;
}

export function getLockoutState(): LockoutState {
  try {
    const raw = window.localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const p = JSON.parse(raw);
    const lockedUntil = Number(p.lockedUntil || 0);
    if (lockedUntil > 0 && Date.now() >= lockedUntil) {
      window.localStorage.removeItem(LOCKOUT_KEY);
      return { attempts: 0, lockedUntil: 0 };
    }
    return { attempts: Number(p.attempts || 0), lockedUntil };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

export function recordFailedLogin(): LockoutState {
  const cur = getLockoutState();
  const attempts = cur.attempts + 1;
  const lockedUntil = attempts >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
  try {
    window.localStorage.setItem(LOCKOUT_KEY, JSON.stringify({ attempts, lockedUntil }));
  } catch {
    // ignore
  }
  return { attempts, lockedUntil };
}

export function resetLoginLockout(): void {
  try {
    window.localStorage.removeItem(LOCKOUT_KEY);
  } catch {
    // ignore
  }
}

const bundledVenues: Venue[] = (rawFestData.venues || []).map((v) => ({
  id: String(v.id),
  name: String(v.name),
  qrOnBrochure: Boolean(v.qrOnBrochure),
  hasCoordinates: Boolean(v.hasCoordinates),
  lat: typeof v.lat === 'number' ? v.lat : null,
  lng: typeof v.lng === 'number' ? v.lng : null,
  mapsUrl: v.mapsUrl ? String(v.mapsUrl) : '',
  coordinatorName: v.coordinatorName ? String(v.coordinatorName) : '',
  description: '',
  capacity: 0,
  liveStatus: '',
  facilities: [],
  howToReach: '',
  directions: [],
}));

const bundledEvents: FestivalEvent[] = sortEvents(
  (rawFestData.events || []).map((ev) => ({
    id: String(ev.id),
    title: String(ev.title),
    hindiName: ev.hindiName ? String(ev.hindiName) : null,
    category: String(ev.category || 'Miscellaneous'),
    description: String(ev.description || ''),
    rules: String(ev.rules || ''),
    judgingCriteria: String(ev.judgingCriteria || ''),
    day: Number(ev.day || 0),
    startTime: String(ev.startTime || ''),
    venueId: String(ev.venueId || ''),
    durationMin: Number(ev.durationMin || 0),
    maxParticipants: Number(ev.maxParticipants || 0),
    maxAccompanists: Number(ev.maxAccompanists || 0),
    maxTotal: Number(ev.maxTotal || 0),
    minMinutes: ev.minMinutes != null ? Number(ev.minMinutes) : null,
    maxMinutes: ev.maxMinutes != null ? Number(ev.maxMinutes) : null,
    setupMinutes: ev.setupMinutes != null ? Number(ev.setupMinutes) : null,
    entriesPerUniversity: Number(ev.entriesPerUniversity || 1),
    coordinatorName: String(ev.coordinatorName || ''),
    coordinatorPhone: String(ev.coordinatorPhone || ''),
  })),
);

const bundledNotices: Notice[] = (rawFestData.notices || []).map((n) => ({
  id: String(n.id),
  title: String(n.title),
  body: String(n.body),
  type: n.type === 'alert' || n.type === 'event' ? n.type : 'general',
  eventId: n.eventId ? String(n.eventId) : null,
  pinned: Boolean(n.pinned),
  createdBy: String(n.createdBy || ''),
  createdAtMillis: Number(n.createdAtMillis || Date.now()),
}));

const bundledContacts: EmergencyContact[] = (rawFestData.emergencyContacts || []).map((c) => ({
  id: String(c.id),
  label: String(c.label),
  phone: String(c.phone),
  order: Number(c.order || 0),
}));

const bundledGallery: GalleryItem[] = (rawFestData.gallery || []).map((g) => ({
  id: String(g.id),
  title: String(g.title),
  caption: String(g.caption || ''),
  day: Number(g.day || 1),
  imageKey: String(g.imageKey || ''),
  featured: Boolean(g.featured),
  order: Number(g.order || 0),
}));

const bundledOfficialContent = rawOfficialContent as unknown as OfficialContent;

interface RouteState {
  path: string;
  parts: string[];
}

function readCurrentRoute(): RouteState {
  const hash = window.location.hash || '';
  const raw = hash.startsWith('#/') ? hash.slice(1) : window.location.pathname || '/';
  const path = normalizePath(raw);
  const parts = path.split('/').filter(Boolean);
  return { path, parts };
}

interface AppContextValue {
  route: RouteState;
  navigate: (path: string) => void;
  prefs: UserPrefs;
  s: AppStrings;
  online: boolean;
  officialContent: OfficialContent;
  events: FestivalEvent[];
  venues: Venue[];
  notices: Notice[];
  contingents: Contingent[];
  emergencyContacts: EmergencyContact[];
  gallery: GalleryItem[];
  performersByEvent: Record<string, PerformerEntry[]>;
  venueMap: Map<string, Venue>;
  unreadCount: number;
  staff: StaffProfile | null;
  accessToken: string | null;
  toast: ToastState | null;
  showToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: () => void;
  setLanguage: (lang: Language) => void;
  toggleSavedEvent: (eventId: string) => void;
  markNoticeRead: (noticeId: string) => void;
  markAllNoticesRead: () => void;
  setMyContingent: (id: string) => void;
  setStaffSession: (staff: StaffProfile | null, token?: string | null) => void;
  refreshRemoteData: () => Promise<void>;
  addLocalNotice: (notice: Notice) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteState>(() => {
    const hash = window.location.hash || '';
    if (hash.startsWith('#/')) {
      const clean = normalizePath(hash.slice(1));
      window.history.replaceState(null, '', clean);
    }
    return readCurrentRoute();
  });

  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [events, setEvents] = useState<FestivalEvent[]>(bundledEvents);
  const [venues, setVenues] = useState<Venue[]>(bundledVenues);
  const [notices, setNotices] = useState<Notice[]>(bundledNotices);
  const [contingents, setContingents] = useState<Contingent[]>([]);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>(bundledContacts);
  const [gallery, setGallery] = useState<GalleryItem[]>(bundledGallery);
  const [performersByEvent] = useState<Record<string, PerformerEntry[]>>({});
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const s = useMemo(() => getStrings(prefs.lang), [prefs.lang]);

  useEffect(() => {
    document.documentElement.lang = prefs.lang === 'hi' ? 'hi' : 'en';
  }, [prefs.lang]);

  const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, variant, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const navigate = useCallback((to: string) => {
    const target = normalizePath(to);
    if (window.location.pathname !== target || window.location.hash.startsWith('#/')) {
      window.history.pushState(null, '', target);
    }
    setRoute(readCurrentRoute());
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(readCurrentRoute());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshRemoteData = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const headers = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    };
    try {
      const [evRes, venRes, notRes, contRes, galRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/events?select=*`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/venues?select=*`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/notices?select=*&order=pinned.desc,created_at.desc`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/contingents?select=*&order=position.asc`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/gallery_images?select=*&order=day.asc,position.asc`, { headers }),
      ]);

      if (evRes.ok) {
        const rows = await evRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const byId = new Map(bundledEvents.map((e) => [e.id, e]));
          const merged = rows.map((r: Record<string, unknown>) => {
            const b = byId.get(String(r.id || ''));
            return {
              id: String(r.id || b?.id || ''),
              title: String(r.title || b?.title || ''),
              hindiName: r.hindi_name ? String(r.hindi_name) : b?.hindiName || null,
              category: String(r.category || b?.category || 'Miscellaneous'),
              description: String(r.description ?? b?.description ?? ''),
              rules: String(r.rules ?? b?.rules ?? ''),
              judgingCriteria: String(r.judging_criteria ?? b?.judgingCriteria ?? ''),
              day: Number(r.day || b?.day || 0),
              startTime: String(r.start_time || b?.startTime || ''),
              venueId: String(r.venue_id || b?.venueId || ''),
              durationMin: Number(r.duration_min || b?.durationMin || 0),
              maxParticipants: Number(r.max_participants ?? b?.maxParticipants ?? 0),
              maxAccompanists: Number(r.max_accompanists ?? b?.maxAccompanists ?? 0),
              maxTotal: Number(r.max_total ?? b?.maxTotal ?? 0),
              minMinutes: r.min_minutes != null ? Number(r.min_minutes) : b?.minMinutes ?? null,
              maxMinutes: r.max_minutes != null ? Number(r.max_minutes) : b?.maxMinutes ?? null,
              setupMinutes: r.setup_minutes != null ? Number(r.setup_minutes) : b?.setupMinutes ?? null,
              entriesPerUniversity: Number(r.entries_per_university ?? b?.entriesPerUniversity ?? 1),
              coordinatorName: String(r.venue_coordinator_name ?? b?.coordinatorName ?? ''),
              coordinatorPhone: String(r.venue_coordinator_phone ?? b?.coordinatorPhone ?? ''),
            };
          });
          setEvents(sortEvents(merged));
        }
      }

      if (venRes.ok) {
        const rows = await venRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const byId = new Map(bundledVenues.map((v) => [v.id, v]));
          setVenues(
            rows.map((r: Record<string, unknown>) => {
              const b = byId.get(String(r.id || ''));
              return {
                id: String(r.id || b?.id || ''),
                name: String(r.name || b?.name || ''),
                qrOnBrochure: Boolean(b?.qrOnBrochure),
                lat: typeof r.lat === 'number' ? r.lat : b?.lat ?? null,
                lng: typeof r.lng === 'number' ? r.lng : b?.lng ?? null,
                mapsUrl: String(r.maps_url || b?.mapsUrl || ''),
                coordinatorName: String(r.coordinator_name ?? b?.coordinatorName ?? ''),
                description: String(r.description ?? b?.description ?? ''),
                capacity: Number(r.capacity ?? b?.capacity ?? 0),
                liveStatus: String(r.live_status ?? ''),
                facilities: Array.isArray(r.facilities) ? r.facilities.map(String) : b?.facilities || [],
                howToReach: String(r.how_to_reach ?? ''),
                directions: Array.isArray(r.directions) ? r.directions : b?.directions || [],
              };
            }),
          );
        }
      }

      if (notRes.ok) {
        const rows = await notRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          setNotices(
            rows.map((r: Record<string, unknown>) => ({
              id: String(r.id || ''),
              title: String(r.title || ''),
              body: String(r.body || ''),
              type: r.type === 'alert' || r.type === 'event' ? r.type : 'general',
              eventId: r.event_id ? String(r.event_id) : null,
              pinned: Boolean(r.pinned),
              createdBy: String(r.created_by || ''),
              createdAtMillis: r.created_at ? Date.parse(String(r.created_at)) : Date.now(),
            })),
          );
        }
      }

      if (contRes.ok) {
        const rows = await contRes.json();
        if (Array.isArray(rows)) {
          setContingents(
            rows.map((r: Record<string, unknown>) => ({
              id: String(r.id || ''),
              universityName: String(r.university_name || ''),
              state: String(r.state || ''),
            })),
          );
        }
      }

      if (galRes.ok) {
        const rows = await galRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          setGallery(
            rows.map((r: Record<string, unknown>, idx: number) => ({
              id: String(r.id || idx),
              title: String(r.caption || 'Festival Photo'),
              caption: String(r.caption || ''),
              day: Number(r.day || 1),
              imageKey: String(r.image_url || ''),
              order: Number(r.position || idx),
            })),
          );
        }
      }
    } catch {
      // Keep bundled data silently when network/backend unreachable
    }
  }, []);

  useEffect(() => {
    void refreshRemoteData();
  }, [refreshRemoteData]);

  // Restore staff session from sessionStorage if present
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.staff && parsed?.token && Date.now() - Number(parsed.lastActive || 0) < 12 * 3600 * 1000) {
        setStaff(parsed.staff);
        setAccessToken(parsed.token);
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const setStaffSession = useCallback((nextStaff: StaffProfile | null, token: string | null = null) => {
    setStaff(nextStaff);
    setAccessToken(token);
    try {
      if (nextStaff && token) {
        window.sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ staff: nextStaff, token, lastActive: Date.now() }),
        );
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const updatePrefs = useCallback((updater: (prev: UserPrefs) => UserPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePrefs(next);
      return next;
    });
  }, []);

  const setLanguage = useCallback(
    (lang: Language) => {
      updatePrefs((prev) => ({ ...prev, lang }));
    },
    [updatePrefs],
  );

  const toggleSavedEvent = useCallback(
    (eventId: string) => {
      setPrefs((prev) => {
        const exists = prev.savedEventIds.includes(eventId);
        const savedEventIds = exists
          ? prev.savedEventIds.filter((id) => id !== eventId)
          : [...prev.savedEventIds, eventId];
        const next = { ...prev, savedEventIds };
        savePrefs(next);
        showToast(exists ? s.removed_from_schedule : s.saved_in_schedule, 'success');
        return next;
      });
    },
    [s.removed_from_schedule, s.saved_in_schedule, showToast],
  );

  const markNoticeRead = useCallback(
    (noticeId: string) => {
      updatePrefs((prev) => {
        if (prev.readNoticeIds.includes(noticeId)) return prev;
        return { ...prev, readNoticeIds: [...prev.readNoticeIds, noticeId] };
      });
    },
    [updatePrefs],
  );

  const markAllNoticesRead = useCallback(() => {
    updatePrefs((prev) => {
      const merged = new Set([...prev.readNoticeIds, ...notices.map((n) => n.id)]);
      return { ...prev, readNoticeIds: Array.from(merged) };
    });
    showToast(s.mark_all_read, 'success');
  }, [notices, s.mark_all_read, showToast, updatePrefs]);

  const setMyContingent = useCallback(
    (id: string) => {
      updatePrefs((prev) => ({ ...prev, myContingentId: id }));
    },
    [updatePrefs],
  );

  const addLocalNotice = useCallback((notice: Notice) => {
    setNotices((prev) => [notice, ...prev]);
  }, []);

  const venueMap = useMemo(() => new Map(venues.map((v) => [v.id, v])), [venues]);

  const unreadCount = useMemo(() => {
    const readSet = new Set(prefs.readNoticeIds);
    return notices.filter((n) => !readSet.has(n.id)).length;
  }, [notices, prefs.readNoticeIds]);

  const value: AppContextValue = useMemo(
    () => ({
      route,
      navigate,
      prefs,
      s,
      online,
      officialContent: bundledOfficialContent,
      events,
      venues,
      notices,
      contingents,
      emergencyContacts,
      gallery,
      performersByEvent,
      venueMap,
      unreadCount,
      staff,
      accessToken,
      toast,
      showToast,
      dismissToast,
      setLanguage,
      toggleSavedEvent,
      markNoticeRead,
      markAllNoticesRead,
      setMyContingent,
      setStaffSession,
      refreshRemoteData,
      addLocalNotice,
    }),
    [
      route,
      navigate,
      prefs,
      s,
      online,
      events,
      venues,
      notices,
      contingents,
      emergencyContacts,
      gallery,
      performersByEvent,
      venueMap,
      unreadCount,
      staff,
      accessToken,
      toast,
      showToast,
      dismissToast,
      setLanguage,
      toggleSavedEvent,
      markNoticeRead,
      markAllNoticesRead,
      setMyContingent,
      setStaffSession,
      refreshRemoteData,
      addLocalNotice,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
