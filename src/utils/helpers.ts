import type { FestivalEvent, StaffRole } from '../types';

export const EVENT_CATEGORIES = [
  'Music',
  'Dance',
  'Theatre',
  'Literary',
  'Fine Arts',
  'Miscellaneous',
] as const;

export const DAY_DATES: Record<number, string> = {
  1: '06-01-2027',
  2: '07-01-2027',
  3: '08-01-2027',
  4: '09-01-2027',
  5: '10-01-2027',
};

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_HI = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];

export function safeHttpsUrl(url: string | null | undefined): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

export function safeMediaUrl(url: string | null | undefined): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (clean.startsWith('/')) {
    if (clean.startsWith('//') || clean.includes('\\') || /[\x00-\x1f]/.test(clean)) return '';
    return clean;
  }
  return safeHttpsUrl(clean);
}

export function safeAppsScriptUrl(url: string | null | undefined): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.hostname !== 'script.google.com' && parsed.hostname !== 'script.googleusercontent.com') {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

export function safeTelHref(phone: string | null | undefined): string {
  const clean = String(phone || '').replace(/[^0-9+]/g, '');
  return clean ? `tel:${clean}` : '';
}

export function safeMailtoHref(email: string | null | undefined, subject = ''): string {
  const clean = String(email || '').trim();
  if (!clean || !clean.includes('@')) return '';
  return subject
    ? `mailto:${clean}?subject=${encodeURIComponent(subject)}`
    : `mailto:${clean}`;
}

export function isCompetitionEvent(ev: Pick<FestivalEvent, 'category'> | null | undefined): boolean {
  return String(ev?.category || '').trim() !== 'Miscellaneous';
}

export function categorySlug(category: string | null | undefined): string {
  return String(category || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatEventDate(dayOrDate: number | string | null | undefined, lang: 'en' | 'hi' = 'en'): string {
  const raw =
    typeof dayOrDate === 'number'
      ? DAY_DATES[dayOrDate]
      : /^\d{1,2}$/.test(String(dayOrDate || '').trim())
        ? DAY_DATES[Number(dayOrDate)]
        : String(dayOrDate || '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!m) return '';
  const day = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const year = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return '';
  const months = lang === 'hi' ? MONTHS_HI : MONTHS_EN;
  return `${day} ${months[monthIdx]} ${year}`;
}

export function startTimeToMinutes(time: string | null | undefined): number {
  const raw = String(time || '').trim();
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return Number.MAX_SAFE_INTEGER;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const amPm = (m[3] || '').toUpperCase();
  if (min < 0 || min > 59) return Number.MAX_SAFE_INTEGER;
  if (amPm) {
    if (h < 1 || h > 12) return Number.MAX_SAFE_INTEGER;
    if (amPm === 'AM' && h === 12) h = 0;
    else if (amPm === 'PM' && h !== 12) h += 12;
  } else if (h < 0 || h > 23) {
    return Number.MAX_SAFE_INTEGER;
  }
  return h * 60 + min;
}

export function formatDisplayDate(val: number | string | Date | null | undefined, fallback = 'Just now'): string {
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatIsoDate(val: string | null | undefined): string {
  const clean = String(val || '').trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean;
  return `${Number(m[3])}-${m[2]}-${m[1]}`;
}

export function formatBrochureTiming(
  ev: Pick<FestivalEvent, 'minMinutes' | 'maxMinutes' | 'durationMin'>,
  tba = 'To be announced',
): string {
  const min = ev?.minMinutes != null ? Number(ev.minMinutes) : NaN;
  const max = ev?.maxMinutes != null ? Number(ev.maxMinutes) : NaN;
  const dur = ev?.durationMin != null ? Number(ev.durationMin) : NaN;
  const hasMin = Number.isFinite(min) && min > 0;
  const hasMax = Number.isFinite(max) && max > 0;
  if (hasMin && hasMax) {
    return min === max ? `${min} mins` : `${min}–${max} mins`;
  }
  if (hasMax) return `Up to ${max} mins`;
  if (Number.isFinite(dur) && dur > 0) return `${dur} mins`;
  return tba;
}

function escapeIcsText(text: string | null | undefined): string {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function downloadEventIcs(ev: FestivalEvent, venueName: string): void {
  const dayNum = ev.day && ev.day > 0 ? ev.day : 1;
  const calDay = 6 + Math.min(4, Math.max(0, dayNum - 1));
  const mins = startTimeToMinutes(ev.startTime);
  const startH = mins < Number.MAX_SAFE_INTEGER ? Math.floor(mins / 60) : 9;
  const startM = mins < Number.MAX_SAFE_INTEGER ? mins % 60 : 30;
  const duration = Math.max(30, Number(ev.durationMin || ev.maxMinutes || 60));

  const endTotal = startH * 60 + startM + duration;
  const endDayOffset = Math.floor(endTotal / 1440);
  const endH = Math.floor((endTotal % 1440) / 60);
  const endM = endTotal % 60;

  const dtStart = `202701${pad2(calDay)}T${pad2(startH)}${pad2(startM)}00`;
  const dtEnd = `202701${pad2(calDay + endDayOffset)}T${pad2(endH)}${pad2(endM)}00`;
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kashi Yuva Mahotsav 2027//BHU Varanasi//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kolkata',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:IST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(ev.id)}@kym2027.bhu.ac.in`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
    `SUMMARY:${escapeIcsText(ev.title)} - Kashi Yuva Mahotsav 2027`,
    `LOCATION:${escapeIcsText(venueName || 'Banaras Hindu University, Varanasi')}`,
    `DESCRIPTION:${escapeIcsText(ev.description || ev.title)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ev.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function hasValidCoordinates(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180
  );
}

export function formatCoords(lat: number | null | undefined, lng: number | null | undefined): string {
  if (!hasValidCoordinates(lat, lng) || typeof lng !== 'number') return '';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lng).toFixed(5)}° ${ew}`;
}

export function matchesRoutePrefix(path: string, prefix: string): boolean {
  const p = path && path.length > 1 ? path.replace(/\/+$/, '') : path || '/';
  const pre = prefix && prefix.length > 1 ? prefix.replace(/\/+$/, '') : prefix || '/';
  if (pre === '/') return p === '/';
  return p === pre || p.startsWith(`${pre}/`);
}

export function getActiveNavId(path: string): string | null {
  const p = path && path.length > 1 ? path.replace(/\/+$/, '') : path || '/';
  if (p === '/') return 'home';
  if (matchesRoutePrefix(p, '/events')) return 'events';
  if (matchesRoutePrefix(p, '/venues')) return 'venues';
  if (matchesRoutePrefix(p, '/notices')) return 'notices';
  if (matchesRoutePrefix(p, '/gallery')) return 'gallery';
  if (matchesRoutePrefix(p, '/lost-found')) return 'lost-found';
  if (matchesRoutePrefix(p, '/accommodation')) return 'accommodation';
  if (matchesRoutePrefix(p, '/settings')) return 'settings';
  if (matchesRoutePrefix(p, '/help')) return 'help';
  return null;
}

export function normalizePath(raw: string): string {
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : '/';
}

export function isStrongStaffPassword(pw: string): boolean {
  const s = String(pw || '');
  return s.length >= 8 && /[A-Za-z]/.test(s) && /[0-9]/.test(s);
}

export const STAFF_ROLES: StaffRole[] = ['super_admin', 'organiser', 'tech_volunteer', 'volunteer'];

export const RoleGuard = {
  canAccessAdmin(role: string, disabled: boolean): boolean {
    return !disabled && STAFF_ROLES.includes(role as StaffRole);
  },
  canManageAll(role: string, disabled: boolean): boolean {
    return !disabled && role === 'super_admin';
  },
  canManageStaff(role: string, disabled: boolean): boolean {
    return !disabled && role === 'super_admin';
  },
  canPostNotices(role: string, disabled: boolean): boolean {
    return !disabled && (role === 'organiser' || role === 'super_admin');
  },
  canManageNotices(role: string, disabled: boolean): boolean {
    return !disabled && role === 'super_admin';
  },
  canViewLostFound(role: string, disabled: boolean): boolean {
    return !disabled && (role === 'volunteer' || role === 'organiser' || role === 'super_admin');
  },
  canManageLostFound(role: string, disabled: boolean): boolean {
    return !disabled && role === 'super_admin';
  },
  canUploadGallery(role: string, disabled: boolean): boolean {
    return !disabled && (role === 'tech_volunteer' || role === 'super_admin');
  },
  canManageLiveStatus(role: string, disabled: boolean): boolean {
    return !disabled && (role === 'tech_volunteer' || role === 'super_admin');
  },
  canDeleteGallery(role: string, disabled: boolean): boolean {
    return !disabled && role === 'super_admin';
  },
  canChangeOwnPassword(role: string, disabled: boolean): boolean {
    return !disabled && (role === 'super_admin' || role === 'organiser' || role === 'tech_volunteer');
  },
  mustForcePasswordChange(role: string, mustChange: boolean): boolean {
    if (role === 'volunteer') return false;
    return Boolean(mustChange);
  },
  allowedAdminTabs(role: string, disabled: boolean): string[] {
    if (disabled || !STAFF_ROLES.includes(role as StaffRole)) return [];
    if (role === 'super_admin') {
      return ['live_status', 'notices', 'events', 'venues', 'gallery', 'lost_found', 'contacts', 'staff', 'audit'];
    }
    if (role === 'organiser') return ['notices', 'lost_found'];
    if (role === 'tech_volunteer') return ['live_status', 'gallery'];
    if (role === 'volunteer') return ['lost_found'];
    return [];
  },
};

export function maskPhone(phone: string | null | undefined): string {
  const clean = String(phone || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '*'.repeat(clean.length);
  return `${clean.slice(0, 2)}${'*'.repeat(clean.length - 4)}${clean.slice(-2)}`;
}

export function getDriveThumbnailUrl(url: string | null | undefined, size = 800): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const safe = safeHttpsUrl(raw);
  if (!safe) return raw.startsWith('/') ? raw : '';
  const idMatch =
    safe.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
    safe.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (idMatch && /drive\.google\.com|googleusercontent\.com/i.test(safe)) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(idMatch[1])}&sz=w${Math.max(200, Math.min(1600, size))}`;
  }
  return safe;
}

export function sortEvents(list: FestivalEvent[]): FestivalEvent[] {
  return [...list].sort((a, b) => {
    const dA = a.day > 0 ? a.day : 99;
    const dB = b.day > 0 ? b.day : 99;
    if (dA !== dB) return dA - dB;
    const tA = startTimeToMinutes(a.startTime);
    const tB = startTimeToMinutes(b.startTime);
    if (tA !== tB) return tA - tB;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
}

export const BHU_CAMPUS_EMBED_URL =
  'https://maps.google.com/maps?q=Banaras+Hindu+University,+Varanasi&z=15&output=embed&iwloc=';
export const BHU_CAMPUS_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Banaras+Hindu+University+Varanasi';

export function venueDirectionsHref(venue: { mapsUrl?: string; lat: number | null; lng: number | null } | null): string {
  if (!venue) return BHU_CAMPUS_MAPS_URL;
  const official = safeHttpsUrl(venue.mapsUrl);
  if (official) return official;
  if (hasValidCoordinates(venue.lat, venue.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}`;
  }
  return '';
}

export function venueEmbedSrc(venue: { name: string; lat: number | null; lng: number | null } | null): string {
  if (!venue) return BHU_CAMPUS_EMBED_URL;
  if (hasValidCoordinates(venue.lat, venue.lng)) {
    return `https://maps.google.com/maps?q=${venue.lat},${venue.lng}&z=17&output=embed&iwloc=`;
  }
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${venue.name}, Banaras Hindu University, Varanasi`)}&z=16&output=embed&iwloc=`;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function extractYouTubeVideoId(input: string | null | undefined): string {
  const clean = String(input || '').trim();
  if (!clean) return '';
  if (YOUTUBE_ID_RE.test(clean)) return clean;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return '';
    let candidate = '';
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const segs = parsed.pathname.split('/').filter(Boolean);
      candidate = segs[0] || '';
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v') || '';
    } else {
      const match = parsed.pathname.match(/^\/(?:live|embed|shorts|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      candidate = match ? match[1] : '';
    }
    return YOUTUBE_ID_RE.test(candidate) ? candidate : '';
  } catch {
    return '';
  }
}

export function youtubeLiveEmbedUrl(input: string | null | undefined): string {
  const id = extractYouTubeVideoId(input);
  if (!id) return '';
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`;
}

export function youtubeWatchUrl(input: string | null | undefined): string {
  const id = extractYouTubeVideoId(input);
  if (!id) return '';
  return `https://www.youtube.com/watch?v=${id}`;
}
