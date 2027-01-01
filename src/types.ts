export type Language = 'en' | 'hi';
export type ThemeMode = 'system' | 'light' | 'dark';

export type StaffRole = 'super_admin' | 'organiser' | 'tech_volunteer' | 'volunteer';

export interface StaffProfile {
  id: string;
  userId: string;
  displayName: string;
  role: StaffRole;
  venueId: string | null;
  disabled: boolean;
  mustChangePassword: boolean;
}

export interface VenueDirection {
  from: string;
  steps: string[];
}

export interface Venue {
  id: string;
  name: string;
  qrOnBrochure?: boolean;
  hasCoordinates?: boolean;
  lat: number | null;
  lng: number | null;
  mapsUrl?: string;
  coordinatorName?: string;
  description?: string;
  capacity?: number;
  liveStatus?: string;
  facilities?: string[];
  howToReach?: string;
  directions?: VenueDirection[];
}

export interface EventScheduleSlot {
  day: number;
  startTime: string;
  venueId: string;
  label?: string;
}

export interface FestivalEvent {
  id: string;
  title: string;
  hindiName: string | null;
  category: string;
  description: string;
  rules: string;
  judgingCriteria: string;
  day: number;
  startTime: string;
  venueId: string;
  slotLabel?: string;
  additionalSlots?: EventScheduleSlot[];
  durationMin: number;
  maxParticipants: number;
  maxAccompanists: number;
  maxTotal: number;
  minMinutes: number | null;
  maxMinutes: number | null;
  setupMinutes: number | null;
  entriesPerUniversity: number;
  coordinatorName: string;
  coordinatorPhone: string;
}

export type PerformanceStatus = 'upcoming' | 'live' | 'done';

export interface PerformanceItem {
  id: string;
  eventId: string;
  contingentId: string | null;
  universityName: string;
  position: number;
  day: number | null;
  venueId: string | null;
  startTime: string;
  endTime: string;
  status: PerformanceStatus;
  notes: string;
  updatedAt: string;
}

export interface PerformerEntry {
  id?: string;
  order: number;
  name: string;
  university: string;
  status: PerformanceStatus;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  type: 'general' | 'event' | 'alert';
  eventId: string | null;
  pinned: boolean;
  createdBy: string;
  createdAtMillis: number;
}

export interface DailyBite {
  id: string;
  day: number;
  headline: string;
  summary: string;
  highlights: string[];
  updatedAt: string;
}

export interface Contingent {
  id: string;
  universityName: string;
  state: string;
}

export interface EmergencyContact {
  id: string;
  label: string;
  phone: string;
  order: number;
}

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  day: number;
  imageKey: string;
  eventId?: string | null;
  status?: 'pending' | 'approved';
  createdBy?: string | null;
  featured?: boolean;
  order: number;
}

export interface LostFoundItem {
  id: string;
  kind: 'lost' | 'found';
  item: string;
  description: string;
  place: string;
  itemDate: string;
  photoUrl: string;
  status: 'open' | 'returned' | 'hidden';
  createdAt: string;
}

export interface DignitaryMessage {
  id: string;
  name: string;
  designation: string;
  organization: string;
  contactLines: string[];
  photo: string;
  paragraphs: string[];
}

export interface Hostel {
  id: string;
  name: string;
  imageUrl: string;
  mapsUrl: string;
}

export interface EmergencyGroup {
  title: string;
  phones: string[];
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface OfficialContact {
  name: string;
  role: string;
  email?: string;
  phone?: string | null;
}

export interface TravelRoute {
  distanceKm: number;
  via: string[];
  from: string;
}

export interface CommitteeMember {
  name: string;
  role: string;
}

export interface CoreCommitteeMember {
  name: string;
  department: string;
  responsibility: string;
}

export interface DeveloperMember {
  name: string;
  details: string;
}

export interface FestCommittee {
  name: string;
  chairperson: string | null;
  coChairperson: string | null;
  members: string[];
}

export interface VenueCommitteeMember {
  name: string;
  department: string;
  role: string;
}

export interface VenueCommittee {
  venueId: string;
  venueName: string;
  eventsNote?: string;
  chairperson: VenueCommitteeMember;
  members: VenueCommitteeMember[];
}

export interface OfficialContent {
  festival: {
    fullName: string;
    brandName: string;
    brandNameHindi: string;
    dates: {
      start: string;
      end: string;
      display: string;
    };
    host: string;
    organiser: string;
    contactEmail: string;
    registrationPortal: string;
    registrationManual: string;
  };
  contacts: OfficialContact[];
  gates: string[];
  howToReach: {
    mainEntry: string;
    options: TravelRoute[];
  };
  culturalProcession: {
    note: string;
    types: string[];
    rules: string[];
  };
  eligibility: string[];
  contingent: {
    maxStrength: number;
    composition: string;
    notes: string[];
  };
  logistics: {
    idCard: string;
    travel: string;
    food: string;
    accommodation: string;
    clothing: string;
    photos: string;
  };
  safetyAndRules: {
    medical: string[];
    discipline: string[];
    props: string;
    disqualification: string;
    newItems: string;
  };
  judgmentAndAppeals: string[];
  about: {
    aiu: string;
    bhu: string;
  };
  organisingCommittee: {
    patron?: CommitteeMember;
    jointSecretary?: CommitteeMember;
    culturalCoordinator?: CommitteeMember;
    organisingSecretary?: CommitteeMember;
    members: CommitteeMember[];
    coreCommittee: CoreCommitteeMember[];
  };
  developerTeam: DeveloperMember[];
  festCommittees: FestCommittee[];
  venueCommittees: VenueCommittee[];
}

export interface UserPrefs {
  lang: Language;
  theme?: ThemeMode;
  savedEventIds: string[];
  readNoticeIds: string[];
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastState {
  message: string;
  variant: ToastVariant;
  id: number;
}

export interface HelpQueryItem {
  id: string;
  category: 'accommodation' | 'schedule' | 'transport' | 'venue' | 'other';
  name: string;
  phone: string;
  university: string;
  message: string;
  status: 'open' | 'resolved';
  staffNote: string;
  createdAt: string;
}

export interface BugReportItem {
  id: string;
  summary: string;
  description: string;
  pageUrl: string;
  reporterName: string;
  reporterContact: string;
  deviceInfo: string;
  status: 'open' | 'resolved';
  staffNote: string;
  createdAt: string;
}

export interface AdminOverviewCounts {
  pushSubscribers: number;
  pendingGallery: number;
  openLostFound: number;
  livePerformances: number;
  openQueries: number;
}
