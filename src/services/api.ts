import {
  DRIVE_UPLOAD_URL,
  INTERNAL_EMAIL_DOMAIN,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  TURNSTILE_SITE_KEY,
} from '../config';
import bundledUnifestRaw from '../data/aiu_unifest_content.json';
import bundledOfficialRaw from '../data/official_fest_data.json';
import type {
  AdminOverviewCounts,
  BugReportItem,
  Contingent,
  DailyBite,
  EmergencyContact,
  FestivalEvent,
  GalleryItem,
  HelpQueryItem,
  Language,
  LostFoundItem,
  Notice,
  OfficialContent,
  PerformanceItem,
  PerformanceStatus,
  StaffProfile,
  StaffRole,
  Venue,
  VenueDirection,
} from '../types';
import { extractDriveFileId, safeAppsScriptUrl, safeHttpsUrl, sortEvents } from '../utils/helpers';
import { isOfflineCacheAllowed } from './storageConsent';

export interface StoredSession {
  accessToken: string;
  refreshToken?: string;
  userId: string;
  email: string;
  expiresAt?: number;
  lastActivityAt: number;
}

export interface StaffLostFoundItem extends LostFoundItem {
  reporterName: string;
  reporterPhone: string;
  photoPath: string;
  signedPhotoUrl?: string;
}

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  action: string;
  target: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface StaffAccountRow {
  id: string;
  userId: string;
  displayName: string;
  role: StaffRole;
  venueId: string | null;
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface DriveImageItem {
  fileId: string;
  name: string;
  caption: string;
  day: number;
  imageUrl: string;
  approved?: boolean;
  featured?: boolean;
}

export interface PublicDataBundle {
  events: FestivalEvent[];
  venues: Venue[];
  notices: Notice[];
  dailyBites: DailyBite[];
  contingents: Contingent[];
  emergencyContacts: EmergencyContact[];
  gallery: GalleryItem[];
  officialContent: OfficialContent;
  driveUploadUrl: string;
  youtubeLiveUrl: string;
  source: 'supabase' | 'bundled';
}

const SESSION_KEY = 'kym_2027_staff_session';
const SESSION_INACTIVITY_MS = 12 * 60 * 60 * 1000; // 12 hours
const DRIVE_CACHE_PREFIX = 'kym_2027_drive_cache_';
const MAX_DIMENSION_PX = 1600;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const REQUEST_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;

// In-memory primary token cache so active requests avoid unnecessary storage reads
let memorySession: StoredSession | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function isTurnstileConfigured(): boolean {
  return Boolean(TURNSTILE_SITE_KEY);
}

export function getLostFoundEndpoint(): string {
  if (!isSupabaseConfigured()) return '';
  return `${SUPABASE_URL}/functions/v1/submit-lost-found`;
}

export function getEffectiveDriveUrl(appConfigDriveUrl?: string): string {
  const candidate = String(appConfigDriveUrl || DRIVE_UPLOAD_URL || '').trim();
  return safeAppsScriptUrl(candidate);
}

export function notifyServiceWorkerClearDataCache(): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
  try {
    navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_DATA_CACHE' });
  } catch {
    // ignore postMessage failures
  }
}

export function readStoredSession(): StoredSession | null {
  if (memorySession) return memorySession;
  try {
    let raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) {
      const legacyRaw = localStorage.getItem(SESSION_KEY);
      if (!legacyRaw) return null;
      // Migrate any legacy localStorage session into sessionStorage and purge it
      sessionStorage.setItem(SESSION_KEY, legacyRaw);
      localStorage.removeItem(SESSION_KEY);
      raw = legacyRaw;
    }
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.accessToken || !parsed?.userId) return null;
    memorySession = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession): void {
  memorySession = session;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    // Remove any legacy localStorage copy so credentials stay session-scoped
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSession(): void {
  memorySession = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function isSessionExpiredByInactivity(session: StoredSession | null): boolean {
  if (!session) return true;
  if (typeof session.expiresAt === 'number' && session.expiresAt > 0 && Date.now() >= session.expiresAt) {
    return true;
  }
  const last = Number(session.lastActivityAt || 0);
  if (!last) return false;
  return Date.now() - last > SESSION_INACTIVITY_MS;
}

export function touchSessionActivity(): void {
  const cur = readStoredSession();
  if (!cur) return;
  const updated: StoredSession = { ...cur, lastActivityAt: Date.now() };
  saveStoredSession(updated);
}

export class ApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, opts?: { code?: string; status?: number }) {
    super(message);
    this.name = 'ApiError';
    this.code = opts?.code;
    this.status = opts?.status;
  }
}

export function translateSupabaseError(
  err: unknown,
  _lang: Language = 'en',
  includeDetailsForStaff = false,
): string {
  const e = (err || {}) as { name?: string; code?: string; status?: number; message?: string };
  const code = String(e.code || '').trim();
  const status = Number(e.status || 0);
  const msg = String(e.message || '').toLowerCase();

  if (code === 'TIMEOUT' || e.name === 'AbortError') {
    return 'The request took too long. Please check your connection and try again.';
  }
  if (code === '401' || status === 401 || msg.includes('jwt expired') || msg.includes('invalid jwt')) {
    return 'Your session expired. Please sign in again.';
  }
  if (code === '42501' || status === 403 || msg.includes('permission denied')) {
    return "You don't have permission to perform this action. Check your role or sign in again.";
  }
  if (msg.includes('invalid login credentials')) {
    return 'Invalid User ID or password.';
  }
  if (code === '23505') {
    if (msg.includes('staff_single_volunteer')) {
      return 'Only one volunteer account is allowed in the system.';
    }
    if (msg.includes('performances_event_id_contingent_id')) {
      return 'This team is already added to this event.';
    }
    if (includeDetailsForStaff) {
      return `Request could not be completed. Please try again. (code: ${code}${status ? `, HTTP ${status}` : ''})`;
    }
  }

  const base = 'Request could not be completed. Please try again.';

  if (!includeDetailsForStaff) return base;
  const parts: string[] = [];
  if (code) parts.push(`code: ${code}`);
  if (status) parts.push(`HTTP ${status}`);
  return parts.length > 0 ? `${base} (${parts.join(', ')})` : base;
}

function buildHeaders(accessToken?: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    ...(extra || {}),
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  return headers;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let code = '';
  let message = `HTTP ${res.status}`;
  try {
    const body = (await res.json()) as {
      code?: string;
      message?: string;
      error?: string;
      error_description?: string;
    };
    code = String(body.code || '');
    message = body.message || body.error_description || body.error || message;
  } catch {
    // ignore non-JSON body
  }
  return new ApiError(message, { code, status: res.status });
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'AbortError') {
      throw new ApiError('The request took too long. Please check your connection and try again.', {
        code: 'TIMEOUT',
      });
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function supabaseFetch<T>(
  path: string,
  options?: {
    method?: string;
    accessToken?: string;
    body?: unknown;
    headers?: Record<string, string>;
    cache?: RequestCache;
  },
): Promise<T> {
  let tokenToUse = options?.accessToken;
  if (tokenToUse) {
    const valid = await getValidAccessToken().catch(() => '');
    if (valid) tokenToUse = valid;
  }
  const headers = buildHeaders(tokenToUse, {
    ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.headers || {}),
  });
  const res = await fetchWithTimeout(`${SUPABASE_URL}${path}`, {
    method: options?.method || 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    ...(options?.cache ? { cache: options.cache } : {}),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

function formatTimeFromPg(val: unknown): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return raw;
  const h = Number(m[1]);
  const min = m[2];
  if (Number.isNaN(h)) return raw;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${min} ${suffix}`;
}

export function mapVenueRow(row: Record<string, unknown>): Venue {
  const rawLat = row.lat ?? row.latitude;
  const rawLng = row.lng ?? row.longitude;
  const lat = rawLat != null && rawLat !== '' && Number.isFinite(Number(rawLat)) ? Number(rawLat) : null;
  const lng = rawLng != null && rawLng !== '' && Number.isFinite(Number(rawLng)) ? Number(rawLng) : null;
  const directions = Array.isArray(row.directions) ? (row.directions as VenueDirection[]) : [];
  const facilities = Array.isArray(row.facilities) ? (row.facilities as string[]) : [];
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    description: String(row.description || ''),
    capacity: row.capacity != null ? Number(row.capacity) : undefined,
    facilities,
    liveStatus: String(row.live_status || 'Open'),
    coordinatorName: String(row.coordinator_name || ''),
    mapsUrl: String(row.maps_url || ''),
    howToReach: String(row.how_to_reach || ''),
    directions,
    lat,
    lng,
    hasCoordinates: lat !== null && lng !== null,
  };
}

export function mapEventRow(
  row: Record<string, unknown>,
  slot?: Record<string, unknown> | null,
): FestivalEvent {
  const minM = row.min_minutes != null ? Number(row.min_minutes) : null;
  const maxM = row.max_minutes != null ? Number(row.max_minutes) : null;
  const setupM = row.setup_minutes != null ? Number(row.setup_minutes) : null;
  const slotLabel = slot?.label ? String(slot.label).trim() : '';
  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    hindiName: null,
    category: String(row.category || 'Miscellaneous'),
    description: String(row.description || ''),
    rules: String(row.rules || ''),
    judgingCriteria: String(row.judging_criteria || ''),
    day: slot?.day != null ? Number(slot.day) : 0,
    startTime: slot?.start_time ? formatTimeFromPg(slot.start_time) : '',
    venueId: slot?.venue_id ? String(slot.venue_id) : '',
    ...(slotLabel ? { slotLabel } : {}),
    durationMin: maxM && maxM > 0 ? maxM : minM && minM > 0 ? minM : 0,
    maxParticipants: Number(row.max_participants ?? 0),
    maxAccompanists: Number(row.max_accompanists ?? 0),
    maxTotal: Number(row.max_total ?? 0),
    minMinutes: minM,
    maxMinutes: maxM,
    setupMinutes: setupM,
    entriesPerUniversity: Number(row.entries_per_university ?? 1),
    coordinatorName: String(row.venue_coordinator_name || ''),
    coordinatorPhone: String(row.venue_coordinator_phone || ''),
  };
}

function mapNoticeRow(row: Record<string, unknown>): Notice {
  const rawType = String(row.type || 'general');
  const type: Notice['type'] =
    rawType === 'event' || rawType === 'alert' ? rawType : 'general';
  const ts = row.created_at ? new Date(String(row.created_at)).getTime() : Date.now();
  return {
    id: String(row.id || ''),
    title: String(row.title || ''),
    body: String(row.body || ''),
    type,
    eventId: row.event_id ? String(row.event_id) : null,
    pinned: Boolean(row.pinned),
    createdBy: String(row.created_by || ''),
    createdAtMillis: Number.isFinite(ts) ? ts : Date.now(),
  };
}

function mapGalleryRow(row: Record<string, unknown>): GalleryItem {
  const rawStatus = String(row.status || 'pending').toLowerCase();
  const status: 'pending' | 'approved' = rawStatus === 'approved' ? 'approved' : 'pending';
  return {
    id: String(row.id || ''),
    title: String(row.caption || 'Festival Photo'),
    caption: String(row.caption || ''),
    day: Number(row.day || 1),
    imageKey: String(row.image_url || row.storage_path || ''),
    eventId: row.event_id ? String(row.event_id) : null,
    status,
    createdBy: row.created_by ? String(row.created_by) : null,
    featured: Boolean(row.featured),
    order: Number(row.position || 0),
  };
}

export async function fetchApprovedGalleryImages(): Promise<GalleryItem[]> {
  if (!isSupabaseConfigured()) {
    return loadBundledData().gallery;
  }
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/gallery_images?select=*&status=eq.approved&order=day.asc,position.asc,created_at.desc',
    { cache: 'no-store' },
  );
  return (rows || [])
    .map(mapGalleryRow)
    .filter((item) => item.status === 'approved');
}

export async function fetchPublicNotices(): Promise<Notice[]> {
  if (!isSupabaseConfigured()) {
    return loadBundledData().notices;
  }
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/notices?select=*&order=pinned.desc,created_at.desc',
  );
  return (rows || []).map(mapNoticeRow);
}

function mapContingentRow(row: Record<string, unknown>): Contingent {
  return {
    id: String(row.id || ''),
    universityName: String(row.university_name || ''),
    state: String(row.state || ''),
  };
}

function mapDailyBiteRow(row: Record<string, unknown>): DailyBite {
  const rawHighlights = Array.isArray(row.highlights)
    ? row.highlights.map((h) => String(h || '').trim()).filter(Boolean)
    : [];
  return {
    id: String(row.id || ''),
    day: Number(row.day || 0),
    headline: String(row.headline || ''),
    summary: String(row.summary || ''),
    highlights: rawHighlights,
    updatedAt: String(row.updated_at || row.created_at || ''),
  };
}

function mapContactRow(row: Record<string, unknown>): EmergencyContact {
  return {
    id: String(row.id || ''),
    label: String(row.label || ''),
    phone: String(row.phone || ''),
    order: Number(row.position || 0),
  };
}

export function loadBundledData(): PublicDataBundle {
  const raw = bundledOfficialRaw as unknown as Record<string, unknown>;
  const official = bundledUnifestRaw as unknown as OfficialContent;
  const rawVenues = Array.isArray(raw.venues) ? (raw.venues as Venue[]) : [];
  const rawEvents = Array.isArray(raw.events) ? (raw.events as FestivalEvent[]) : [];
  const rawNotices = Array.isArray(raw.notices) ? (raw.notices as Notice[]) : [];
  const rawContingents = Array.isArray(raw.contingents) ? (raw.contingents as Contingent[]) : [];
  const rawContacts = Array.isArray(raw.emergencyContacts)
    ? (raw.emergencyContacts as EmergencyContact[])
    : [];
  const rawGallery = Array.isArray(raw.gallery) ? (raw.gallery as GalleryItem[]) : [];

  const rawDailyBites = Array.isArray(raw.dailyBites) ? (raw.dailyBites as DailyBite[]) : [];
  return {
    venues: rawVenues,
    events: sortEvents(rawEvents),
    notices: rawNotices,
    dailyBites: rawDailyBites,
    contingents: rawContingents,
    emergencyContacts: rawContacts,
    gallery: rawGallery,
    officialContent: official,
    driveUploadUrl: DRIVE_UPLOAD_URL,
    youtubeLiveUrl: '',
    source: 'bundled',
  };
}

export async function fetchAllPublicData(): Promise<PublicDataBundle> {
  const bundled = loadBundledData();
  if (!isSupabaseConfigured()) {
    return bundled;
  }

  const [venuesRes, eventsRes, slotsRes, noticesRes, dailyBitesRes, contingentsRes, contactsRes, galleryRes, configRes] =
    await Promise.all([
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/venues?select=*&order=name.asc'),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/events?select=*&order=title.asc'),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/event_slots?select=*&order=day.asc,position.asc').catch(
        () => [] as Record<string, unknown>[],
      ),
      supabaseFetch<Record<string, unknown>[]>(
        '/rest/v1/notices?select=*&order=pinned.desc,created_at.desc',
      ),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/daily_bites?select=*&order=day.asc').catch(
        () => [] as Record<string, unknown>[],
      ),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/contingents?select=*&order=position.asc').catch(
        () => [] as Record<string, unknown>[],
      ),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/festival_contacts?select=*&order=position.asc').catch(
        () => [] as Record<string, unknown>[],
      ),
      fetchApprovedGalleryImages().catch(() => null),
      supabaseFetch<Record<string, unknown>[]>('/rest/v1/app_config?select=key,value').catch(
        () => [] as Record<string, unknown>[],
      ),
    ]);

  // Merge coordinates from bundled venues when Supabase venue rows lack lat/lng columns
  // and exclude any retired venue rows no longer present in official_fest_data.json
  const bundledVenueCoords = new Map(bundled.venues.map((v) => [v.id, v]));
  const venues: Venue[] = (venuesRes || [])
    .map((row) => {
      const mapped = mapVenueRow(row);
      if (!mapped.hasCoordinates) {
        const local = bundledVenueCoords.get(mapped.id);
        if (local && local.lat !== null && local.lng !== null) {
          return {
            ...mapped,
            lat: local.lat,
            lng: local.lng,
            hasCoordinates: true,
            qrOnBrochure: mapped.qrOnBrochure ?? local.qrOnBrochure,
          };
        }
      }
      return mapped;
    })
    .filter((v) => bundledVenueCoords.has(v.id));

  // Group slots per event so multi-day events (e.g. One Act Play) show on every scheduled day
  const slotsByEvent = new Map<string, Record<string, unknown>[]>();
  for (const s of slotsRes || []) {
    const evId = String(s.event_id || '');
    if (!evId) continue;
    const list = slotsByEvent.get(evId) || [];
    list.push(s);
    slotsByEvent.set(evId, list);
  }
  const bundledEventsById = new Map(bundled.events.map((e) => [e.id, e]));
  const events = sortEvents(
    (eventsRes || []).map((row) => {
      const evId = String(row.id || '');
      const eventSlots = slotsByEvent.get(evId) || [];
      const firstSlot = eventSlots[0];
      const mapped = mapEventRow(row, firstSlot);
      const local = bundledEventsById.get(mapped.id);
      const remoteAdditional = eventSlots
        .slice(1)
        .map((s) => ({
          day: s.day != null ? Number(s.day) : 0,
          startTime: s.start_time ? formatTimeFromPg(s.start_time) : mapped.startTime,
          venueId: s.venue_id ? String(s.venue_id) : mapped.venueId,
          label: s.label ? String(s.label) : undefined,
        }))
        .filter((s) => s.day > 0);
      const fallbackAdditional =
        local?.additionalSlots && local.additionalSlots.length > 0
          ? local.additionalSlots.filter(
              (slot) => !(slot.day === mapped.day && slot.startTime === mapped.startTime),
            )
          : [];
      const additionalSlots =
        remoteAdditional.length > 0
          ? remoteAdditional
          : fallbackAdditional.length > 0
            ? fallbackAdditional
            : undefined;
      if (local) {
        const mergedSlotLabel =
          mapped.slotLabel || (additionalSlots?.length ? local.slotLabel : undefined);
        return {
          ...mapped,
          day: mapped.day || local.day,
          startTime: mapped.startTime || local.startTime,
          venueId: mapped.venueId || local.venueId,
          ...(mergedSlotLabel ? { slotLabel: mergedSlotLabel } : {}),
          ...(additionalSlots ? { additionalSlots } : {}),
        };
      }
      return additionalSlots ? { ...mapped, additionalSlots } : mapped;
    }),
  );

  let driveUploadUrl = DRIVE_UPLOAD_URL;
  let youtubeLiveUrl = '';
  for (const cfg of configRes || []) {
    const key = String(cfg.key);
    const val = cfg.value as { url?: string } | string | null;
    const strVal =
      typeof val === 'string'
        ? val.trim()
        : val && typeof val === 'object' && typeof val.url === 'string'
          ? val.url.trim()
          : '';
    if (key === 'drive_upload_url' && strVal) driveUploadUrl = strVal;
    if (key === 'youtube_live_url') youtubeLiveUrl = strVal;
  }

  const mappedNotices = (noticesRes || []).map(mapNoticeRow);
  const mappedDailyBites = (dailyBitesRes || [])
    .map(mapDailyBiteRow)
    .filter((b) => Number.isInteger(b.day) && b.day >= 1 && b.day <= 5)
    .sort((a, b) => a.day - b.day);

  return {
    venues: venues.length > 0 ? venues : bundled.venues,
    events: events.length > 0 ? events : bundled.events,
    notices: mappedNotices.length > 0 ? mappedNotices : bundled.notices,
    dailyBites: mappedDailyBites,
    contingents: (contingentsRes || []).length > 0 ? contingentsRes.map(mapContingentRow) : bundled.contingents,
    emergencyContacts:
      (contactsRes || []).length > 0 ? contactsRes.map(mapContactRow) : bundled.emergencyContacts,
    gallery: galleryRes !== null ? galleryRes : bundled.gallery,
    officialContent: bundled.officialContent,
    driveUploadUrl,
    youtubeLiveUrl,
    source: 'supabase',
  };
}

// =========================================================================
// Google Drive Gallery Feed (Apps Script)
// =========================================================================
export function getCachedDriveImages(folder: 'gallery' = 'gallery'): DriveImageItem[] {
  if (!isOfflineCacheAllowed()) return [];
  try {
    const raw = localStorage.getItem(`${DRIVE_CACHE_PREFIX}${folder}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DriveImageItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchDriveImages(
  scriptUrl: string,
  folder: 'gallery' = 'gallery',
): Promise<DriveImageItem[]> {
  const safe = getEffectiveDriveUrl(scriptUrl);
  if (!safe) return [];
  const url = `${safe}${safe.includes('?') ? '&' : '?'}action=list&folder=${encodeURIComponent(folder)}`;
  const res = await fetchWithTimeout(url, { method: 'GET', cache: 'no-store' });
  if (!res.ok) throw new Error(`Drive gallery HTTP ${res.status}`);
  const data = (await res.json()) as { ok?: boolean; images?: Record<string, unknown>[] };
  const rows = Array.isArray(data.images) ? data.images : [];
  const mapped: DriveImageItem[] = rows
    .map((im) => ({
      fileId: String(im.fileId || im.id || ''),
      name: String(im.name || ''),
      caption: String(im.caption || im.name || ''),
      day: Number(im.day || 1),
      imageUrl: safeHttpsUrl(String(im.imageUrl || im.url || '')),
    }))
    .filter((im) => Boolean(im.fileId && im.imageUrl));
  if (isOfflineCacheAllowed()) {
    try {
      localStorage.setItem(`${DRIVE_CACHE_PREFIX}${folder}`, JSON.stringify(mapped));
    } catch {
      // ignore quota
    }
  }
  return mapped;
}

// =========================================================================
// Public Lost & Found (Edge Function GET & POST multipart + Turnstile)
// =========================================================================
export async function fetchPublicLostItems(): Promise<LostFoundItem[]> {
  const endpoint = getLostFoundEndpoint();
  if (!endpoint) return [];
  const res = await fetchWithTimeout(endpoint, { method: 'GET' });
  if (!res.ok) throw await parseErrorResponse(res);
  const data = (await res.json()) as { items?: Record<string, unknown>[] };
  const rows = Array.isArray(data.items) ? data.items : [];
  return rows.map((r) => ({
    id: String(r.id || ''),
    kind: r.kind === 'found' ? 'found' : 'lost',
    item: String(r.item || ''),
    description: String(r.description || ''),
    place: String(r.place || ''),
    itemDate: String(r.itemDate ?? r.item_date ?? ''),
    photoUrl: safeHttpsUrl(String(r.photoUrl ?? r.photo_url ?? '')),
    status: r.status === 'returned' || r.status === 'hidden' ? r.status : 'open',
    createdAt: String(r.createdAt ?? r.created_at ?? ''),
  }));
}

export interface SubmitLostFoundPayload {
  kind: 'lost' | 'found';
  item: string;
  place: string;
  itemDate: string;
  description: string;
  reporterName: string;
  reporterPhone: string;
}

export async function submitLostFoundReport(
  payload: SubmitLostFoundPayload,
  file: File | null,
  turnstileToken: string,
  clientRequestId?: string,
): Promise<{ id?: string; duplicate?: boolean }> {
  const endpoint = getLostFoundEndpoint();
  if (!endpoint) throw new Error('Lost & Found service is not configured.');
  const fd = new FormData();
  fd.append('kind', payload.kind);
  fd.append('item', payload.item);
  fd.append('place', payload.place);
  fd.append('item_date', payload.itemDate);
  fd.append('description', payload.description);
  fd.append('reporter_name', payload.reporterName);
  fd.append('reporter_phone', payload.reporterPhone);
  fd.append('cf-turnstile-response', turnstileToken);
  if (clientRequestId) {
    fd.append('client_request_id', clientRequestId);
  }
  if (file) {
    const { blob, ext } = await compressImageToBlob(file);
    fd.append('photo', blob, `photo.${ext}`);
  }
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
      body: fd,
    },
    UPLOAD_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; duplicate?: boolean };
  return { id: data.id, duplicate: Boolean(data.duplicate) };
}

// =========================================================================
// Auth & Staff Profile
// =========================================================================
export async function signInStaff(userIdInput: string, password: string): Promise<{
  session: StoredSession;
  profile: StaffProfile;
}> {
  const trimmed = userIdInput.trim();
  const email = trimmed.includes('@') ? trimmed : `${trimmed}@${INTERNAL_EMAIL_DOMAIN}`;
  const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    user: { id: string; email?: string };
  };
  const session: StoredSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    userId: data.user.id,
    email: data.user.email || email,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
    lastActivityAt: Date.now(),
  };
  saveStoredSession(session);
  notifyServiceWorkerClearDataCache();
  const profile = await fetchCurrentStaffProfile(session.accessToken, session.userId);
  if (!profile || profile.disabled) {
    clearStoredSession();
    throw new ApiError('Staff profile not found or account is disabled.', { status: 403 });
  }
  return { session, profile };
}

export async function refreshStaffToken(refreshToken: string): Promise<StoredSession> {
  if (!isSupabaseConfigured() || !refreshToken) {
    throw new Error('No refresh token available.');
  }
  const cur = readStoredSession();
  const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) {
    clearStoredSession();
    throw new ApiError('Session expired.', { status: res.status });
  }
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    expires_at?: number;
    user?: { id?: string; email?: string };
  };
  if (!data.access_token) {
    clearStoredSession();
    throw new ApiError('Session expired.', { status: 401 });
  }
  const expiresAtMs = data.expires_at
    ? data.expires_at * 1000
    : Date.now() + Number(data.expires_in || 3600) * 1000;
  const session: StoredSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    userId: data.user?.id || cur?.userId || '',
    email: data.user?.email || cur?.email || '',
    expiresAt: expiresAtMs,
    lastActivityAt: cur?.lastActivityAt || Date.now(),
  };
  saveStoredSession(session);
  return session;
}

let refreshInFlight: Promise<string> | null = null;

export async function getValidAccessToken(): Promise<string> {
  const session = readStoredSession();
  if (!session) return '';
  if (session.expiresAt && session.expiresAt - 60 * 1000 > Date.now()) {
    return session.accessToken;
  }
  const refreshToken = session.refreshToken;
  if (!refreshToken) {
    return session.expiresAt && session.expiresAt <= Date.now() ? '' : session.accessToken;
  }
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const refreshed = await refreshStaffToken(refreshToken);
      return refreshed.accessToken;
    } catch {
      clearStoredSession();
      return '';
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function signOutStaff(accessToken?: string): Promise<void> {
  const token = accessToken || (await getValidAccessToken().catch(() => ''));
  if (token && isSupabaseConfigured()) {
    try {
      await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: buildHeaders(token),
      });
    } catch {
      // ignore network failure on sign out
    }
  }
  clearStoredSession();
  notifyServiceWorkerClearDataCache();
}

export async function fetchCurrentStaffProfile(
  accessToken: string,
  userId: string,
): Promise<StaffProfile | null> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/staff?id=eq.${encodeURIComponent(userId)}&select=id,user_id,display_name,role,venue_id,disabled,must_change_password`,
    { accessToken },
  );
  const row = rows?.[0];
  if (!row) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    displayName: String(row.display_name),
    role: String(row.role) as StaffRole,
    venueId: row.venue_id ? String(row.venue_id) : null,
    disabled: Boolean(row.disabled),
    mustChangePassword: Boolean(row.must_change_password),
  };
}

export interface MfaTotpFactor {
  id: string;
  friendlyName: string;
  status: 'verified' | 'unverified';
  createdAt?: string;
}

export interface MfaStatus {
  aal: 'aal1' | 'aal2';
  factors: MfaTotpFactor[];
}

export interface MfaEnrollmentResult {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

export function getSessionAal(accessToken: string): 'aal1' | 'aal2' {
  try {
    const parts = String(accessToken || '').split('.');
    if (parts.length < 2) return 'aal1';
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { aal?: unknown };
    return payload?.aal === 'aal2' ? 'aal2' : 'aal1';
  } catch {
    return 'aal1';
  }
}

export async function fetchStaffMfaStatus(accessToken: string): Promise<MfaStatus> {
  const user = await supabaseFetch<{
    factors?: Array<{
      id?: string;
      factor_type?: string;
      friendly_name?: string;
      status?: string;
      created_at?: string;
    }>;
  }>('/auth/v1/user', { accessToken, cache: 'no-store' });
  const activeToken = (await getValidAccessToken().catch(() => '')) || accessToken;
  const factors: MfaTotpFactor[] = (Array.isArray(user?.factors) ? user.factors : [])
    .filter((f) => f && f.factor_type === 'totp' && f.id)
    .map((f) => ({
      id: String(f.id),
      friendlyName: String(f.friendly_name || 'Authenticator'),
      status: f.status === 'verified' ? 'verified' : 'unverified',
      createdAt: f.created_at ? String(f.created_at) : undefined,
    }));
  return {
    aal: getSessionAal(activeToken),
    factors,
  };
}

export async function enrollStaffTotp(
  accessToken: string,
  friendlyName = 'KYM Admin Authenticator',
): Promise<MfaEnrollmentResult> {
  const res = await supabaseFetch<{
    id?: string;
    totp?: { qr_code?: string; secret?: string; uri?: string };
  }>('/auth/v1/factors', {
    method: 'POST',
    accessToken,
    body: {
      factor_type: 'totp',
      friendly_name: friendlyName.trim().slice(0, 64) || 'KYM Admin Authenticator',
    },
  });
  const factorId = String(res?.id || '').trim();
  const rawQr = String(res?.totp?.qr_code || '').trim();
  const qrCode = /^data:image\/(?:svg\+xml|png|jpeg|webp)[;,]/i.test(rawQr) ? rawQr : '';
  const secret = String(res?.totp?.secret || '').trim();
  const uri = String(res?.totp?.uri || '').trim();
  if (!factorId || !secret) {
    throw new ApiError('Could not start two-factor authentication setup.', { status: 502 });
  }
  return { factorId, qrCode, secret, uri };
}

export async function verifyStaffTotp(
  accessToken: string,
  factorId: string,
  code: string,
): Promise<StoredSession> {
  const cleanCode = String(code || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new ApiError('Enter the 6-digit code from your authenticator app.', { status: 400 });
  }
  const challenge = await supabaseFetch<{ id?: string }>(
    `/auth/v1/factors/${encodeURIComponent(factorId)}/challenge`,
    { method: 'POST', accessToken, body: {} },
  );
  const challengeId = String(challenge?.id || '').trim();
  if (!challengeId) {
    throw new ApiError('Could not create verification challenge.', { status: 502 });
  }
  const data = await supabaseFetch<{
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { id?: string; email?: string };
  }>(`/auth/v1/factors/${encodeURIComponent(factorId)}/verify`, {
    method: 'POST',
    accessToken,
    body: { challenge_id: challengeId, code: cleanCode },
  });
  if (!data?.access_token) {
    throw new ApiError('Verification failed. Please check the 6-digit code.', { status: 401 });
  }
  const cur = readStoredSession();
  const upgraded: StoredSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || cur?.refreshToken,
    userId: data.user?.id || cur?.userId || '',
    email: data.user?.email || cur?.email || '',
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : cur?.expiresAt,
    lastActivityAt: Date.now(),
  };
  saveStoredSession(upgraded);
  return upgraded;
}

export async function unenrollStaffTotp(accessToken: string, factorId: string): Promise<void> {
  await supabaseFetch(`/auth/v1/factors/${encodeURIComponent(factorId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function changeOwnStaffPassword(
  accessToken: string,
  newPassword: string,
): Promise<void> {
  await supabaseFetch('/auth/v1/user', {
    method: 'PUT',
    accessToken,
    body: { password: newPassword },
  });
  await supabaseFetch('/rest/v1/rpc/clear_must_change_password', {
    method: 'POST',
    accessToken,
    body: {},
  });
}

// =========================================================================
// Storage Helpers (gallery public bucket & lost-found private bucket)
// =========================================================================
export async function deleteStorageObject(
  accessToken: string,
  bucket: 'gallery' | 'lost-found',
  storagePath: string,
): Promise<void> {
  const clean = storagePath.replace(/^\/+/, '');
  if (!clean) return;
  const encoded = clean.split('/').map(encodeURIComponent).join('/');
  try {
    await fetchWithTimeout(`${SUPABASE_URL}/storage/v1/object/${bucket}/${encoded}`, {
      method: 'DELETE',
      headers: buildHeaders(accessToken),
    });
  } catch {
    // best effort cleanup
  }
}

export async function compressImageToBlob(
  file: File,
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!file || !file.type || !allowed.includes(file.type.toLowerCase())) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read the selected image file.'));
      i.src = objUrl;
    });
    const maxDim = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
    const scale = Math.min(1, MAX_DIMENSION_PX / maxDim);
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compression is not available in this browser.');
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
        'image/jpeg',
        0.8,
      );
    });
    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error('Image is still larger than 2 MB after compression. Please pick a smaller image.');
    }
    return { blob, mimeType: 'image/jpeg', ext: 'jpg' };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function prepareImageForUpload(file: File): Promise<string> {
  const { blob } = await compressImageToBlob(file);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      resolve(comma >= 0 ? str.slice(comma + 1) : str);
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image.'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadGalleryImage(
  accessToken: string,
  file: File,
  meta: {
    day: number;
    caption: string;
    eventId?: string | null;
    status: 'pending' | 'approved';
    createdBy?: string | null;
    driveUrl?: string;
  },
): Promise<void> {
  const token = (await getValidAccessToken().catch(() => '')) || accessToken;
  const safeDay = Math.min(5, Math.max(1, Number(meta.day || 1)));
  const safeDrive = safeAppsScriptUrl(meta.driveUrl || '');

  if (safeDrive) {
    const driveRes = await uploadGalleryToDrive(safeDrive, file, {
      day: safeDay,
      caption: meta.caption,
      featured: false,
    });
    const fileId = String(driveRes.fileId || '').trim();
    const imageUrl =
      safeHttpsUrl(String(driveRes.imageUrl || '')) ||
      (fileId ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}` : '');
    if (!imageUrl) {
      throw new Error('Google Drive did not return an image URL.');
    }
    await supabaseFetch('/rest/v1/gallery_images', {
      method: 'POST',
      accessToken: token,
      body: {
        storage_path: imageUrl,
        image_url: imageUrl,
        day: safeDay,
        caption: meta.caption.trim().slice(0, 120) || null,
        event_id: meta.eventId || null,
        status: meta.status === 'approved' ? 'approved' : 'pending',
        ...(meta.createdBy ? { created_by: meta.createdBy } : {}),
      },
    });
    return;
  }

  const { blob, mimeType, ext } = await compressImageToBlob(file);
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const safeName = `${Date.now()}_${randomPart}.${ext}`;
  const storagePath = `day-${safeDay}/${safeName}`;

  const uploadRes = await fetchWithTimeout(
    `${SUPABASE_URL}/storage/v1/object/gallery/${storagePath}`,
    {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': mimeType,
        'x-upsert': 'false',
      },
      body: blob,
    },
    UPLOAD_TIMEOUT_MS,
  );
  if (!uploadRes.ok) {
    throw await parseErrorResponse(uploadRes);
  }

  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/gallery/${storagePath}`;
  try {
    await supabaseFetch('/rest/v1/gallery_images', {
      method: 'POST',
      accessToken: token,
      body: {
        storage_path: storagePath,
        image_url: publicUrl,
        day: safeDay,
        caption: meta.caption.trim().slice(0, 120) || null,
        event_id: meta.eventId || null,
        status: meta.status === 'approved' ? 'approved' : 'pending',
        ...(meta.createdBy ? { created_by: meta.createdBy } : {}),
      },
    });
  } catch (err) {
    // Clean up orphaned upload when DB insert fails
    await deleteStorageObject(token, 'gallery', storagePath);
    throw err;
  }
}

export async function uploadGalleryToDrive(
  webAppUrl: string,
  file: File,
  opts: { day: number; caption: string; featured?: boolean },
): Promise<Record<string, unknown>> {
  const url = safeAppsScriptUrl(webAppUrl);
  if (!url) throw new Error('Google Drive URL is not configured.');
  const token = await getValidAccessToken();
  if (!token) throw new ApiError('Unauthorized', { status: 401 });
  const base64 = await prepareImageForUpload(file);
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upload_gallery',
        token,
        base64,
        day: Math.min(5, Math.max(1, Number(opts.day || 1))),
        caption: String(opts.caption || '').trim().slice(0, 120),
        featured: Boolean(opts.featured),
      }),
    },
    UPLOAD_TIMEOUT_MS,
  );
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || 'Upload failed.'));
  }
  return json;
}

export async function listAdminDrive(
  webAppUrl: string,
  category: 'gallery' | 'lost_found' = 'gallery',
): Promise<DriveImageItem[]> {
  const url = safeAppsScriptUrl(webAppUrl);
  if (!url) throw new Error('Google Drive URL is not configured.');
  const token = await getValidAccessToken();
  if (!token) throw new ApiError('Unauthorized', { status: 401 });
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'list_admin', token, category }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    images?: Record<string, unknown>[];
  };
  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || 'Could not load admin items.'));
  }
  return (Array.isArray(json.images) ? json.images : [])
    .map((im) => ({
      fileId: String(im.fileId || im.id || ''),
      name: String(im.name || ''),
      caption: String(im.caption || im.name || ''),
      day: Number(im.day || 1),
      imageUrl: safeHttpsUrl(String(im.imageUrl || im.url || '')),
      approved: im.approved === true,
      featured: Boolean(im.featured),
    }))
    .filter((im) => Boolean(im.fileId));
}

export async function approveDriveItem(webAppUrl: string, fileId: string): Promise<void> {
  const url = safeAppsScriptUrl(webAppUrl);
  const token = await getValidAccessToken();
  if (!url || !token) throw new ApiError('Unauthorized', { status: 401 });
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'approve', token, fileId }),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || 'Could not approve item.'));
  }
}

export async function deleteDriveItem(webAppUrl: string, fileId: string): Promise<void> {
  const url = safeAppsScriptUrl(webAppUrl);
  const token = await getValidAccessToken();
  if (!url || !token) throw new ApiError('Unauthorized', { status: 401 });
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'delete', token, fileId }),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || 'Could not delete item.'));
  }
}

export async function deleteGalleryImage(
  accessToken: string,
  id: string,
  storagePath: string,
  imageUrl?: string,
  driveUrl?: string,
): Promise<{ driveWarning?: string }> {
  await supabaseFetch(`/rest/v1/gallery_images?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
  if (storagePath && !storagePath.startsWith('http')) {
    await deleteStorageObject(accessToken, 'gallery', storagePath);
    return {};
  }
  const driveFileId = extractDriveFileId(imageUrl || storagePath);
  const safeDrive = safeAppsScriptUrl(driveUrl || '');
  if (driveFileId && safeDrive) {
    try {
      await deleteDriveItem(safeDrive, driveFileId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown Google Drive error.';
      return {
        driveWarning: `Photo removed from Supabase gallery, but could not trash the Google Drive file: ${msg}`,
      };
    }
  }
  return {};
}

export async function updateGalleryImage(
  accessToken: string,
  id: string,
  patch: { caption: string; day: number; eventId: string | null },
): Promise<void> {
  const dayNum = Number(patch.day);
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 5) {
    throw new Error('Festival day must be between 1 and 5.');
  }
  const updated = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/gallery_images?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      accessToken,
      headers: { Prefer: 'return=representation' },
      body: {
        caption: patch.caption.trim() || null,
        day: dayNum,
        event_id: patch.eventId ? patch.eventId : null,
      },
    },
  );
  if (!Array.isArray(updated) || updated.length === 0) {
    const err = new Error(
      'Photo was not updated. It may have been deleted or you may not have permission to edit it.',
    ) as Error & { code?: string };
    err.code = 'NO_ROW_UPDATED';
    throw err;
  }
}

export async function approveGalleryImage(accessToken: string, id: string): Promise<void> {
  const updated = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/gallery_images?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      accessToken,
      headers: { Prefer: 'return=representation' },
      body: { status: 'approved' },
    },
  );
  if (!Array.isArray(updated) || updated.length === 0) {
    const err = new Error(
      'Photo was not published. It may have been removed or you may not have permission.',
    ) as Error & { code?: string };
    err.code = 'NO_ROW_UPDATED';
    throw err;
  }
}

export async function setGalleryImageFeatured(
  accessToken: string,
  id: string,
  featured: boolean,
): Promise<void> {
  const updated = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/gallery_images?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      accessToken,
      headers: { Prefer: 'return=representation' },
      body: { featured: Boolean(featured) },
    },
  );
  if (!Array.isArray(updated) || updated.length === 0) {
    const err = new Error(
      'Could not update featured status. It may have been removed or you may not have permission.',
    ) as Error & { code?: string };
    err.code = 'NO_ROW_UPDATED';
    throw err;
  }
}

export async function createSignedLostFoundUrl(
  accessToken: string,
  photoPath: string,
  expiresInSec = 3600,
): Promise<string> {
  const clean = photoPath.replace(/^\/+/, '');
  if (!clean) return '';
  const encoded = clean.split('/').map(encodeURIComponent).join('/');
  const res = await supabaseFetch<{ signedURL?: string; signedUrl?: string }>(
    `/storage/v1/object/sign/lost-found/${encoded}`,
    {
      method: 'POST',
      accessToken,
      body: { expiresIn: expiresInSec },
    },
  );
  const rel = res?.signedURL || res?.signedUrl || '';
  if (!rel) return '';
  return rel.startsWith('http')
    ? rel
    : `${SUPABASE_URL}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}`;
}

// =========================================================================
// Admin CRUD & RPCs (exact table & RPC names from supabase/migrations/)
// =========================================================================
export async function adminCreateNotice(
  accessToken: string,
  payload: {
    title: string;
    body: string;
    type: Notice['type'];
    pinned: boolean;
    eventId?: string | null;
    clientRequestId?: string;
  },
): Promise<{ id?: string; duplicate?: boolean } | null> {
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    body: payload.body.trim(),
    type: payload.type,
    pinned: payload.pinned,
    event_id: payload.eventId || null,
  };
  if (payload.clientRequestId) body.client_request_id = payload.clientRequestId;
  try {
    const rows = await supabaseFetch<Array<{ id?: string }>>('/rest/v1/notices', {
      method: 'POST',
      accessToken,
      headers: { Prefer: 'return=representation' },
      body,
    });
    return Array.isArray(rows) && rows[0] ? { id: rows[0].id, duplicate: false } : { duplicate: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (payload.clientRequestId && /23505|duplicate|already exists|conflict/i.test(msg)) {
      return { duplicate: true };
    }
    throw err;
  }
}

export async function adminUpdateNotice(
  accessToken: string,
  id: string,
  payload: Partial<{ title: string; body: string; type: Notice['type']; pinned: boolean; eventId: string | null }>,
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (payload.title !== undefined) body.title = payload.title.trim();
  if (payload.body !== undefined) body.body = payload.body.trim();
  if (payload.type !== undefined) body.type = payload.type;
  if (payload.pinned !== undefined) body.pinned = payload.pinned;
  if (payload.eventId !== undefined) body.event_id = payload.eventId || null;
  await supabaseFetch(`/rest/v1/notices?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken,
    body,
  });
}

export async function adminDeleteNotice(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/notices?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function adminSaveDailyBite(
  accessToken: string,
  payload: {
    day: number;
    headline: string;
    summary: string;
    highlights: string[];
  },
): Promise<DailyBite | null> {
  const day = Math.trunc(Number(payload.day));
  if (day < 1 || day > 5) {
    throw new Error('Festival day must be between 1 and 5.');
  }
  const headline = payload.headline.trim().slice(0, 120);
  const summary = payload.summary.trim().slice(0, 1200);
  if (!headline || !summary) {
    throw new Error('Headline and summary are required.');
  }
  const highlights = payload.highlights
    .map((h) => h.trim())
    .filter(Boolean)
    .slice(0, 8);

  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/daily_bites?on_conflict=day',
    {
      method: 'POST',
      accessToken,
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: {
        day,
        headline,
        summary,
        highlights,
      },
    },
  );
  return Array.isArray(rows) && rows[0] ? mapDailyBiteRow(rows[0]) : null;
}

export async function adminDeleteDailyBite(accessToken: string, day: number): Promise<void> {
  const safeDay = Math.trunc(Number(day));
  if (safeDay < 1 || safeDay > 5) {
    throw new Error('Festival day must be between 1 and 5.');
  }
  await supabaseFetch(`/rest/v1/daily_bites?day=eq.${encodeURIComponent(String(safeDay))}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function adminSaveEvent(
  accessToken: string,
  id: string,
  payload: {
    title: string;
    hindiName?: string;
    category: string;
    description: string;
    rules: string;
    judgingCriteria: string;
    coordinatorName: string;
    coordinatorPhone: string;
  },
  isNew: boolean,
): Promise<void> {
  const body = {
    ...(isNew ? { id: id.trim() } : {}),
    title: payload.title.trim(),
    category: payload.category,
    description: payload.description.trim() || null,
    rules: payload.rules.trim() || null,
    judging_criteria: payload.judgingCriteria.trim() || null,
    venue_coordinator_name: payload.coordinatorName.trim() || null,
    venue_coordinator_phone: payload.coordinatorPhone.trim() || null,
  };
  await supabaseFetch(
    isNew ? '/rest/v1/events' : `/rest/v1/events?id=eq.${encodeURIComponent(id)}`,
    {
      method: isNew ? 'POST' : 'PATCH',
      accessToken,
      body,
    },
  );
}

export async function adminDeleteEvent(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/events?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function adminUpdateVenueStatus(
  accessToken: string,
  venueId: string,
  liveStatus: string,
  extra?: { coordinatorName?: string; mapsUrl?: string; description?: string },
): Promise<void> {
  const body: Record<string, unknown> = { live_status: liveStatus };
  if (extra?.coordinatorName !== undefined) body.coordinator_name = extra.coordinatorName.trim() || null;
  if (extra?.mapsUrl !== undefined) {
    const rawMaps = extra.mapsUrl.trim();
    if (!rawMaps) {
      body.maps_url = null;
    } else {
      const checked = safeHttpsUrl(rawMaps);
      if (!checked) {
        throw new ApiError('Maps URL must be a valid https:// link.', { status: 400 });
      }
      body.maps_url = checked;
    }
  }
  if (extra?.description !== undefined) body.description = extra.description.trim() || null;
  await supabaseFetch(`/rest/v1/venues?id=eq.${encodeURIComponent(venueId)}`, {
    method: 'PATCH',
    accessToken,
    body,
  });
}

export async function adminFetchLostFound(accessToken: string): Promise<StaffLostFoundItem[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/lost_found_items?select=*&order=created_at.desc',
    { accessToken },
  );
  const items: StaffLostFoundItem[] = (rows || []).map((r) => ({
    id: String(r.id || ''),
    kind: r.kind === 'found' ? 'found' : 'lost',
    item: String(r.item || ''),
    description: String(r.description || ''),
    place: String(r.place || ''),
    itemDate: String(r.item_date || ''),
    photoPath: String(r.photo_path || ''),
    photoUrl: '',
    status: r.status === 'returned' || r.status === 'hidden' ? r.status : 'open',
    createdAt: String(r.created_at || ''),
    reporterName: String(r.reporter_name || ''),
    reporterPhone: String(r.reporter_phone || ''),
  }));
  await Promise.all(
    items.map(async (it) => {
      if (it.photoPath) {
        const directUrl = safeHttpsUrl(it.photoPath);
        if (directUrl) {
          it.signedPhotoUrl = directUrl;
          return;
        }
        try {
          it.signedPhotoUrl = await createSignedLostFoundUrl(accessToken, it.photoPath);
        } catch {
          it.signedPhotoUrl = '';
        }
      }
    }),
  );
  return items;
}

export async function adminUpdateLostFoundStatus(
  accessToken: string,
  id: string,
  status: 'open' | 'returned' | 'hidden',
): Promise<void> {
  await supabaseFetch(`/rest/v1/lost_found_items?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken,
    body: { status },
  });
}

export async function adminDeleteLostFound(
  accessToken: string,
  id: string,
  photoPath?: string,
  driveUrl?: string,
): Promise<{ driveWarning?: string }> {
  await supabaseFetch(`/rest/v1/lost_found_items?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
  if (!photoPath) return {};
  if (!photoPath.startsWith('http')) {
    await deleteStorageObject(accessToken, 'lost-found', photoPath);
    return {};
  }
  const driveFileId = extractDriveFileId(photoPath);
  const safeDrive = safeAppsScriptUrl(driveUrl || '');
  if (driveFileId && safeDrive) {
    try {
      await deleteDriveItem(safeDrive, driveFileId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown Google Drive error.';
      return {
        driveWarning: `Report deleted from Supabase, but could not trash the Google Drive photo: ${msg}`,
      };
    }
  } else if (driveFileId) {
    return {
      driveWarning:
        'Report deleted from Supabase, but Google Drive URL is not configured so the Drive photo was not trashed.',
    };
  }
  return {};
}

export async function adminFetchGalleryRows(
  accessToken: string,
): Promise<Array<GalleryItem & { storagePath: string }>> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/gallery_images?select=*&order=day.asc,position.asc,created_at.desc',
    { accessToken, cache: 'no-store' },
  );
  return (rows || []).map((r) => ({
    ...mapGalleryRow(r),
    storagePath: String(r.storage_path || ''),
  }));
}

export async function adminSaveContact(
  accessToken: string,
  contact: { id: string; label: string; phone: string; position: number },
  isNew: boolean,
): Promise<void> {
  await supabaseFetch(
    isNew ? '/rest/v1/festival_contacts' : `/rest/v1/festival_contacts?id=eq.${encodeURIComponent(contact.id)}`,
    {
      method: isNew ? 'POST' : 'PATCH',
      accessToken,
      body: isNew
        ? { id: contact.id.trim(), label: contact.label.trim(), phone: contact.phone.trim(), position: contact.position }
        : { label: contact.label.trim(), phone: contact.phone.trim(), position: contact.position },
    },
  );
}

export async function adminDeleteContact(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/festival_contacts?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function upsertAppConfig(
  accessToken: string,
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  await supabaseFetch('/rest/v1/app_config', {
    method: 'POST',
    accessToken,
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: { key, value },
  });
}

export async function adminSaveDriveUrl(accessToken: string, url: string): Promise<void> {
  await upsertAppConfig(accessToken, 'drive_upload_url', { url: url.trim() });
}

export async function adminSaveYouTubeLiveUrl(accessToken: string, url: string): Promise<void> {
  await upsertAppConfig(accessToken, 'youtube_live_url', { url: url.trim() });
}

export async function adminUpdateStaffAccount(
  accessToken: string,
  staffId: string,
  patch: Partial<{ disabled: boolean; display_name: string; role: StaffRole }>,
): Promise<void> {
  await supabaseFetch(`/rest/v1/staff?id=eq.${encodeURIComponent(staffId)}`, {
    method: 'PATCH',
    accessToken,
    body: patch,
  });
}

export async function adminFetchStaff(accessToken: string): Promise<StaffAccountRow[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/staff?select=id,user_id,display_name,role,venue_id,disabled,must_change_password,created_at,last_login_at&order=created_at.asc',
    { accessToken },
  );
  return (rows || []).map((r) => ({
    id: String(r.id || ''),
    userId: String(r.user_id || ''),
    displayName: String(r.display_name || ''),
    role: String(r.role) as StaffRole,
    venueId: r.venue_id ? String(r.venue_id) : null,
    disabled: Boolean(r.disabled),
    mustChangePassword: Boolean(r.must_change_password),
    createdAt: r.created_at ? String(r.created_at) : undefined,
    lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
  }));
}

export async function adminCreateStaffAccount(
  accessToken: string,
  payload: { userId: string; displayName: string; password: string; role: StaffRole },
): Promise<void> {
  await supabaseFetch('/rest/v1/rpc/create_staff_account', {
    method: 'POST',
    accessToken,
    body: {
      p_user_id: payload.userId.trim(),
      p_display_name: payload.displayName.trim(),
      p_password: payload.password,
      p_role: payload.role,
    },
  });
}

export async function adminResetStaffPassword(
  accessToken: string,
  staffId: string,
  newPassword: string,
): Promise<void> {
  await supabaseFetch('/rest/v1/rpc/reset_staff_password', {
    method: 'POST',
    accessToken,
    body: {
      p_staff_id: staffId,
      p_new_password: newPassword,
    },
  });
}

export async function adminDeleteStaffAccount(accessToken: string, staffId: string): Promise<void> {
  await supabaseFetch('/rest/v1/rpc/delete_staff_account', {
    method: 'POST',
    accessToken,
    body: { p_staff_id: staffId },
  });
}

export async function adminFetchAuditLog(accessToken: string): Promise<AuditLogRow[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/audit_log?select=*&order=created_at.desc&limit=100',
    { accessToken },
  );
  return (rows || []).map((r) => ({
    id: String(r.id || ''),
    actorId: r.actor_id ? String(r.actor_id) : null,
    action: String(r.action || ''),
    target: r.target ? String(r.target) : null,
    details: (r.details as Record<string, unknown>) || {},
    createdAt: String(r.created_at || ''),
  }));
}

export interface AuditPerformanceLabel {
  id: string;
  eventId: string;
  universityName: string;
}

export async function adminFetchPerformanceLabels(
  accessToken: string,
): Promise<AuditPerformanceLabel[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/performances?select=id,event_id,university_name',
    { accessToken },
  );
  return (rows || []).map((r) => ({
    id: String(r.id || ''),
    eventId: String(r.event_id || ''),
    universityName: String(r.university_name || ''),
  }));
}

// =========================================================================
// Live Performance Status (public.performances & RPCs)
// =========================================================================
function mapPerformanceRow(row: Record<string, unknown>): PerformanceItem {
  const rawStatus = String(row.status || 'upcoming');
  const status: PerformanceStatus =
    rawStatus === 'live' || rawStatus === 'done' ? rawStatus : 'upcoming';
  return {
    id: String(row.id || ''),
    eventId: String(row.event_id || ''),
    contingentId: row.contingent_id ? String(row.contingent_id) : null,
    universityName: String(row.university_name || ''),
    position: Number(row.position ?? 1),
    day: row.day != null ? Number(row.day) : null,
    venueId: row.venue_id ? String(row.venue_id) : null,
    startTime: row.start_time ? formatTimeFromPg(row.start_time) : '',
    endTime: row.end_time ? formatTimeFromPg(row.end_time) : '',
    status,
    notes: row.notes ? String(row.notes) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
  };
}

export async function fetchPerformancesByEvent(eventId: string): Promise<PerformanceItem[]> {
  if (!isSupabaseConfigured() || !eventId) return [];
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/performances?event_id=eq.${encodeURIComponent(eventId)}&select=id,event_id,contingent_id,university_name,position,day,venue_id,start_time,end_time,status,notes,updated_at&order=position.asc,id.asc`,
  );
  return (rows || []).map(mapPerformanceRow);
}

export async function fetchLivePerformances(): Promise<PerformanceItem[]> {
  if (!isSupabaseConfigured()) return [];
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/performances?status=eq.live&select=id,event_id,contingent_id,university_name,position,day,venue_id,start_time,end_time,status,notes,updated_at&order=updated_at.desc',
  );
  return (rows || []).map(mapPerformanceRow);
}

export async function adminCreatePerformance(
  accessToken: string,
  payload: {
    eventId: string;
    universityName: string;
    contingentId?: string | null;
    position: number;
    day?: number | null;
    venueId?: string | null;
    notes?: string;
    clientRequestId?: string;
  },
): Promise<{ duplicate?: boolean }> {
  const body: Record<string, unknown> = {
    event_id: payload.eventId,
    university_name: payload.universityName.trim().slice(0, 160),
    contingent_id: payload.contingentId || null,
    position: Math.max(1, Number(payload.position || 1)),
    day: payload.day != null && payload.day > 0 ? payload.day : null,
    venue_id: payload.venueId || null,
    notes: payload.notes?.trim().slice(0, 240) || null,
    status: 'upcoming',
  };
  if (payload.clientRequestId) body.client_request_id = payload.clientRequestId;
  try {
    await supabaseFetch('/rest/v1/performances', {
      method: 'POST',
      accessToken,
      body,
    });
    return { duplicate: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (payload.clientRequestId && /23505|duplicate|already exists|conflict/i.test(msg)) {
      return { duplicate: true };
    }
    throw err;
  }
}

export async function adminUpdatePerformance(
  accessToken: string,
  id: string,
  payload: {
    universityName: string;
    contingentId?: string | null;
    day?: number | null;
    venueId?: string | null;
    notes?: string;
  },
): Promise<void> {
  await supabaseFetch(`/rest/v1/performances?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken,
    body: {
      university_name: payload.universityName.trim().slice(0, 160),
      contingent_id: payload.contingentId || null,
      day: payload.day != null && payload.day > 0 ? payload.day : null,
      venue_id: payload.venueId || null,
      notes: payload.notes?.trim().slice(0, 240) || null,
    },
  });
}

export async function adminDeletePerformance(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/performances?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function adminSetTeamStatus(
  accessToken: string,
  performanceId: string,
  status: PerformanceStatus,
): Promise<void> {
  await supabaseFetch('/rest/v1/rpc/set_team_status', {
    method: 'POST',
    accessToken,
    body: {
      p_performance_id: performanceId,
      p_new_status: status,
    },
  });
}

export async function adminStartNextTeam(
  accessToken: string,
  eventId: string,
): Promise<string | null> {
  const nextId = await supabaseFetch<string | null>('/rest/v1/rpc/start_next_team', {
    method: 'POST',
    accessToken,
    body: { p_event_id: eventId },
  });
  return nextId ? String(nextId) : null;
}

export async function adminReorderPerformances(
  accessToken: string,
  eventId: string,
  orderedIds: string[],
): Promise<void> {
  await supabaseFetch('/rest/v1/rpc/reorder_performances', {
    method: 'POST',
    accessToken,
    body: {
      p_event_id: eventId,
      p_ids: orderedIds,
    },
  });
}

// =========================================================================
// Helpdesk Queries & Admin Overview Counts
// =========================================================================
export async function submitHelpQuery(payload: {
  category: HelpQueryItem['category'];
  name: string;
  phone?: string;
  university?: string;
  message: string;
  turnstileToken: string;
  clientRequestId?: string;
}): Promise<{ id?: string; duplicate?: boolean }> {
  if (!isSupabaseConfigured()) throw new Error('Helpdesk service is not configured.');
  const res = await fetchWithTimeout(`${SUPABASE_URL}/functions/v1/submit-help-query`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; duplicate?: boolean };
  return { id: data.id, duplicate: Boolean(data.duplicate) };
}

export async function adminFetchHelpQueries(accessToken: string): Promise<HelpQueryItem[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/help_queries?select=*&order=status.asc,created_at.desc',
    { accessToken, cache: 'no-store' },
  );
  return (rows || []).map((r) => ({
    id: String(r.id || ''),
    category: (['accommodation', 'schedule', 'transport', 'venue', 'other'].includes(String(r.category))
      ? String(r.category)
      : 'other') as HelpQueryItem['category'],
    name: String(r.name || ''),
    phone: String(r.phone || ''),
    university: String(r.university || ''),
    message: String(r.message || ''),
    status: r.status === 'resolved' ? 'resolved' : 'open',
    staffNote: String(r.staff_note || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function adminUpdateHelpQueryStatus(
  accessToken: string,
  id: string,
  status: 'open' | 'resolved',
  staffNote?: string,
): Promise<void> {
  await supabaseFetch(`/rest/v1/help_queries?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken,
    body: {
      status,
      ...(staffNote !== undefined ? { staff_note: staffNote.trim().slice(0, 300) || null } : {}),
      updated_at: new Date().toISOString(),
    },
  });
}

export async function adminDeleteHelpQuery(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/help_queries?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function adminFetchOverviewCounts(accessToken: string): Promise<AdminOverviewCounts> {
  const res = await supabaseFetch<Record<string, unknown>>('/rest/v1/rpc/get_admin_overview_counts', {
    method: 'POST',
    accessToken,
    body: {},
  });
  return {
    pushSubscribers: Number(res?.push_subscribers || 0),
    pendingGallery: Number(res?.pending_gallery || 0),
    openLostFound: Number(res?.open_lost_found || 0),
    livePerformances: Number(res?.live_performances || 0),
    openQueries: Number(res?.open_queries || 0),
  };
}

// =========================================================================
// Public Site Visitor Counter (footer, visible to everyone)
// =========================================================================
const VISIT_COUNTED_KEY = 'kym_2027_visit_counted';
let siteVisitsPromise: Promise<number | null> | null = null;

export function fetchOrIncrementSiteVisits(): Promise<number | null> {
  if (!isSupabaseConfigured()) return Promise.resolve(null);
  if (siteVisitsPromise) return siteVisitsPromise;

  siteVisitsPromise = (async () => {
    let alreadyCounted = false;
    try {
      alreadyCounted = window.sessionStorage.getItem(VISIT_COUNTED_KEY) === '1';
    } catch {
      alreadyCounted = false;
    }

    try {
      if (!alreadyCounted) {
        const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/rpc/increment_site_visits`, {
          method: 'POST',
          cache: 'no-store',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        });
        if (!res.ok) return null;
        const count = Number(await res.json());
        if (!Number.isFinite(count) || count < 0) return null;
        try {
          window.sessionStorage.setItem(VISIT_COUNTED_KEY, '1');
        } catch {
          // ignore storage errors
        }
        return Math.round(count);
      }

      const res = await fetchWithTimeout(
        `${SUPABASE_URL}/rest/v1/site_stats?id=eq.main&select=visit_count&limit=1`,
        {
          method: 'GET',
          cache: 'no-store',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        },
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{ visit_count?: number }>;
      const count = Number(rows[0]?.visit_count);
      return Number.isFinite(count) && count >= 0 ? Math.round(count) : null;
    } catch {
      return null;
    }
  })();

  return siteVisitsPromise;
}

// =========================================================================
// Bug Reports (public submit via RPC, super_admin read/update/delete)
// =========================================================================
export async function submitBugReport(payload: {
  summary: string;
  description: string;
  pageUrl?: string;
  reporterName?: string;
  reporterContact?: string;
  deviceInfo?: string;
  turnstileToken: string;
  clientRequestId?: string;
}): Promise<{ id?: string; duplicate?: boolean }> {
  if (!isSupabaseConfigured()) {
    throw new Error('Bug report service is not configured right now.');
  }
  const res = await fetchWithTimeout(`${SUPABASE_URL}/functions/v1/submit-bug-report`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; duplicate?: boolean };
  return { id: data.id, duplicate: Boolean(data.duplicate) };
}

export async function adminFetchBugReports(accessToken: string): Promise<BugReportItem[]> {
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    '/rest/v1/bug_reports?select=*&order=status.asc,created_at.desc',
    { accessToken, cache: 'no-store' },
  );
  return (rows || []).map((r) => ({
    id: String(r.id || ''),
    summary: String(r.summary || ''),
    description: String(r.description || ''),
    pageUrl: String(r.page_url || ''),
    reporterName: String(r.reporter_name || ''),
    reporterContact: String(r.reporter_contact || ''),
    deviceInfo: String(r.device_info || ''),
    status: r.status === 'resolved' ? 'resolved' : 'open',
    staffNote: String(r.staff_note || ''),
    createdAt: String(r.created_at || ''),
  }));
}

export async function adminUpdateBugReportStatus(
  accessToken: string,
  id: string,
  status: 'open' | 'resolved',
  staffNote?: string,
): Promise<void> {
  await supabaseFetch(`/rest/v1/bug_reports?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    accessToken,
    body: {
      status,
      ...(staffNote !== undefined ? { staff_note: staffNote.trim().slice(0, 300) || null } : {}),
      updated_at: new Date().toISOString(),
    },
  });
}

export async function adminDeleteBugReport(accessToken: string, id: string): Promise<void> {
  await supabaseFetch(`/rest/v1/bug_reports?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accessToken,
  });
}



