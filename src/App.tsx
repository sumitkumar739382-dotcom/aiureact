import { Suspense, lazy, useEffect } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { trackPageView } from './services/analytics';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { getVenuePhotoUrl } from './data/staticContent';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const EventsPage = lazy(() =>
  import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })),
);
const EventDetailPage = lazy(() =>
  import('./pages/EventsPage').then((m) => ({ default: m.EventDetailPage })),
);
const VenuesPage = lazy(() =>
  import('./pages/VenuesPage').then((m) => ({ default: m.VenuesPage })),
);
const VenueDetailPage = lazy(() =>
  import('./pages/VenuesPage').then((m) => ({ default: m.VenueDetailPage })),
);
const NoticesPage = lazy(() =>
  import('./pages/NoticesPage').then((m) => ({ default: m.NoticesPage })),
);
const NoticeDetailPage = lazy(() =>
  import('./pages/NoticesPage').then((m) => ({ default: m.NoticeDetailPage })),
);
const GalleryPage = lazy(() =>
  import('./pages/GalleryPage').then((m) => ({ default: m.GalleryPage })),
);
const LostFoundPage = lazy(() =>
  import('./pages/LostFoundPage').then((m) => ({ default: m.LostFoundPage })),
);
const AccommodationPage = lazy(() =>
  import('./pages/AccommodationPage').then((m) => ({ default: m.AccommodationPage })),
);
const HelpPage = lazy(() =>
  import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })),
);
const AboutPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.AboutPage })),
);
const CommitteePage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.CommitteePage })),
);
const MessagesPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.MessagesPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.PrivacyPage })),
);
const RulesInfoPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.RulesInfoPage })),
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const UniversitiesPage = lazy(() =>
  import('./pages/UniversitiesPage').then((m) => ({ default: m.UniversitiesPage })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);

const SITE_ORIGIN = 'https://youthfestbhu.vercel.app';

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function RouteView() {
  const { route, navigate, s, events, venues, notices } = useApp();
  const [seg0, seg1] = route.parts;

  const isKnownRoute =
    !seg0 ||
    [
      'events',
      'venues',
      'notices',
      'gallery',
      'lost-found',
      'accommodation',
      'help',
      'messages',
      'committee',
      'universities',
      'rules-info',
      'about',
      'schedule',
      'settings',
      'privacy',
      'admin',
      'staff-login',
    ].includes(seg0);

  // Dynamic SEO title, description, canonical, OG & Twitter tags per route
  useEffect(() => {
    const base = s.welcome_title;
    let title = `${base} — BHU Varanasi`;
    let desc =
      "Official guide for Kashi Yuva Mahotsav 2027 — AIU's 40th Inter-University North Central Zone Youth Festival (UNIFEST) hosted by Banaras Hindu University, Varanasi, 6–10 January 2027.";
    let previewImage = `${SITE_ORIGIN}/images/banner-desktop.webp`;
    let previewImageAlt = 'Kashi Yuva Mahotsav 2027 banner — Banaras Hindu University, Varanasi';

    if (seg0 === 'events' && seg1) {
      const ev = events.find((e) => e.id === seg1);
      title = ev ? `${ev.title} — ${base}` : `${s.nav_events} — ${base}`;
      if (ev?.description) desc = ev.description.slice(0, 155);
      previewImage = `${SITE_ORIGIN}/images/img_cultural_music_dance.webp`;
      previewImageAlt = ev ? `${ev.title} — Kashi Yuva Mahotsav 2027` : previewImageAlt;
    } else if (seg0 === 'events') {
      title = `${s.nav_events} — ${base}`;
      desc = 'Full schedule, rules, judging criteria, and venue coordinators for all Kashi Yuva Mahotsav 2027 events.';
      previewImage = `${SITE_ORIGIN}/images/img_cultural_music_dance.webp`;
    } else if (seg0 === 'venues' && seg1) {
      const v = venues.find((item) => item.id === seg1);
      title = v ? `${v.name} — ${base}` : `${s.nav_venues} — ${base}`;
      if (v?.description) desc = v.description.slice(0, 155);
      if (v) {
        const venueImg = getVenuePhotoUrl(v.id);
        if (venueImg.startsWith('/')) previewImage = `${SITE_ORIGIN}${venueImg}`;
        else if (venueImg.startsWith('https://')) previewImage = venueImg;
        previewImageAlt = `${v.name} — Banaras Hindu University`;
      }
    } else if (seg0 === 'venues') {
      title = `${s.nav_venues} — ${base}`;
      desc = 'Interactive campus map, live status, directions, and facilities for BHU festival venues.';
    } else if (seg0 === 'notices' && seg1) {
      const n = notices.find((item) => item.id === seg1);
      title = n ? `${n.title} — ${base}` : `${s.nav_notices} — ${base}`;
      if (n?.body) desc = n.body.slice(0, 155);
    } else if (seg0 === 'notices') {
      title = `${s.nav_notices} — ${base}`;
      desc = 'Official notices, alerts, and schedule announcements for Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'gallery') {
      title = `${s.gallery_title} — ${base}`;
      desc = 'Official festival photo gallery from Kashi Yuva Mahotsav 2027 at Banaras Hindu University.';
    } else if (seg0 === 'lost-found') {
      title = `${s.lost_found_title} — ${base}`;
      desc = 'Report lost or found items securely during Kashi Yuva Mahotsav 2027 at BHU.';
    } else if (seg0 === 'accommodation') {
      title = `${s.accommodation_title} — ${base}`;
      desc = 'Hostel locations and maps for participating university contingents at BHU Varanasi.';
    } else if (seg0 === 'help') {
      title = `${s.nav_help} — ${base}`;
      desc = 'Official festival contacts, BHU emergency numbers, and FAQs for Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'messages') {
      title = `${s.messages_title} — ${base}`;
      desc = 'Official welcome messages from AIU and BHU dignitaries for Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'committee') {
      title = `${s.committee_title} — ${base}`;
      desc = 'Organising committee, core committee, and developer team for Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'universities') {
      title = `${s.universities_title} — ${base}`;
      desc = 'Provisional alphabetical list of universities participating in Kashi Yuva Mahotsav 2027 at BHU Varanasi.';
    } else if (seg0 === 'rules-info') {
      title = `${s.rules_info_title} — ${base}`;
      desc = 'Eligibility, contingent rules, accommodation, medical, discipline, and appeals for UNIFEST 2027.';
    } else if (seg0 === 'about') {
      title = `${s.about_festival_title} — ${base}`;
      desc = 'About the Association of Indian Universities (AIU), Banaras Hindu University (BHU), and Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'schedule') {
      title = `${s.my_schedule_title} — ${base}`;
      desc = 'View your saved Kashi Yuva Mahotsav 2027 events organised chronologically by festival day.';
    } else if (seg0 === 'settings') {
      title = `${s.settings_title} — ${base}`;
      desc = 'Manage your saved schedule and offline app installation.';
    } else if (seg0 === 'privacy') {
      title = `${s.privacy_policy_title} — ${base}`;
      desc =
        'Privacy notice explaining browser storage, Lost & Found report privacy, staff sessions, and data rights for Kashi Yuva Mahotsav 2027.';
    } else if (seg0 === 'admin' || seg0 === 'staff-login') {
      title = `${s.tile_admin} — ${base}`;
      desc = 'Authorised staff portal for managing Kashi Yuva Mahotsav 2027 notices, events, venues, gallery photos, and live status.';
    } else if (!isKnownRoute) {
      title = `Page Not Found — ${base}`;
      desc = 'The requested page could not be found on the Kashi Yuva Mahotsav 2027 official guide website.';
    }

    const canonicalUrl = `${SITE_ORIGIN}${route.path === '/' ? '/' : route.path}`;

    document.title = title;
    setCanonical(canonicalUrl);
    setMetaTag('name', 'description', desc);
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', desc);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:image', previewImage);
    setMetaTag('property', 'og:image:alt', previewImageAlt);
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', desc);
    setMetaTag('name', 'twitter:image', previewImage);
    setMetaTag('name', 'twitter:image:alt', previewImageAlt);
    setMetaTag('name', 'robots', seg0 === 'admin' || seg0 === 'staff-login' || !isKnownRoute ? 'noindex' : 'index, follow');
    trackPageView(route.path, title);
  }, [route.path, seg0, seg1, s, events, venues, notices, isKnownRoute]);

  const renderRoute = () => {
    if (!seg0) return <HomePage />;
    if (seg0 === 'events') return seg1 ? <EventDetailPage eventId={seg1} /> : <EventsPage />;
    if (seg0 === 'venues') return seg1 ? <VenueDetailPage venueId={seg1} /> : <VenuesPage />;
    if (seg0 === 'notices') return seg1 ? <NoticeDetailPage noticeId={seg1} /> : <NoticesPage />;
    if (seg0 === 'gallery') return <GalleryPage />;
    if (seg0 === 'lost-found') return <LostFoundPage />;
    if (seg0 === 'accommodation') return <AccommodationPage />;
    if (seg0 === 'help') return <HelpPage />;
    if (seg0 === 'messages') return <MessagesPage />;
    if (seg0 === 'committee') return <CommitteePage />;
    if (seg0 === 'universities') return <UniversitiesPage />;
    if (seg0 === 'rules-info') return <RulesInfoPage />;
    if (seg0 === 'about') return <AboutPage />;
    if (seg0 === 'schedule') return <SchedulePage />;
    if (seg0 === 'settings') return <SettingsPage />;
    if (seg0 === 'privacy') return <PrivacyPage />;
    if (seg0 === 'admin' || seg0 === 'staff-login') return <AdminPage />;

    return (
      <section className="fest-card fest-card-pad empty-state stack-md">
        <div>
          <span className="pill pill-saffron-solid">404</span>
        </div>
        <h1 className="m-0 font-display">Page Not Found</h1>
        <p className="muted-text m-0">
          The page you are looking for does not exist or may have moved. Head back to the festival home page or browse events and venues.
        </p>
        <div className="row-wrap">
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            {s.nav_home}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => navigate('/events')}>
            {s.nav_events}
          </button>
        </div>
      </section>
    );
  };

  return (
    <ErrorBoundary key={route.path}>
      <Suspense
        fallback={
          <div className="fest-card fest-card-pad text-sm muted-text" role="status" aria-live="polite">
            Loading…
          </div>
        }
      >
        {renderRoute()}
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <ErrorBoundary>
          <RouteView />
        </ErrorBoundary>
      </Layout>
      <Analytics />
    </AppProvider>
  );
}
