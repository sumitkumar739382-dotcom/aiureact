import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { EventDetailPage, EventsPage } from './pages/EventsPage';
import { VenueDetailPage, VenuesPage } from './pages/VenuesPage';
import { NoticeDetailPage, NoticesPage } from './pages/NoticesPage';
import { GalleryPage } from './pages/GalleryPage';
import { AccommodationPage } from './pages/AccommodationPage';
import { LostFoundPage } from './pages/LostFoundPage';
import { HelpPage } from './pages/HelpPage';
import {
  AboutPage,
  CommitteePage,
  MessagesPage,
  PrivacyPage,
  RulesInfoPage,
} from './pages/InfoPages';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

function RouteView() {
  const { route, s, events, venues, notices } = useApp();
  const [section, param] = route.parts;

  useEffect(() => {
    const base = s.welcome_title;
    let pageTitle = base;
    if (section === 'events' && param) {
      const ev = events.find((e) => e.id === decodeURIComponent(param));
      pageTitle = ev ? `${ev.title} · ${base}` : `${s.nav_events} · ${base}`;
    } else if (section === 'events') {
      pageTitle = `${s.nav_events} · ${base}`;
    } else if (section === 'venues' && param) {
      const v = venues.find((item) => item.id === decodeURIComponent(param));
      pageTitle = v ? `${v.name} · ${base}` : `${s.nav_venues} · ${base}`;
    } else if (section === 'venues') {
      pageTitle = `${s.nav_venues} · ${base}`;
    } else if (section === 'notices' && param) {
      const n = notices.find((item) => item.id === decodeURIComponent(param));
      pageTitle = n ? `${n.title} · ${base}` : `${s.nav_notices} · ${base}`;
    } else if (section === 'notices') {
      pageTitle = `${s.nav_notices} · ${base}`;
    } else if (section === 'gallery') {
      pageTitle = `${s.gallery_title} · ${base}`;
    } else if (section === 'lost-found') {
      pageTitle = `${s.lost_found_title} · ${base}`;
    } else if (section === 'accommodation') {
      pageTitle = `${s.accommodation_title} · ${base}`;
    } else if (section === 'help') {
      pageTitle = `${s.nav_help} · ${base}`;
    } else if (section === 'messages') {
      pageTitle = `${s.messages_title} · ${base}`;
    } else if (section === 'committee') {
      pageTitle = `${s.committee_title} · ${base}`;
    } else if (section === 'rules-info') {
      pageTitle = `${s.rules_info_title} · ${base}`;
    } else if (section === 'about') {
      pageTitle = `${s.about_festival_title} · ${base}`;
    } else if (section === 'settings') {
      pageTitle = `${s.settings_title} · ${base}`;
    } else if (section === 'privacy') {
      pageTitle = `${s.privacy_policy_title} · ${base}`;
    } else if (section === 'admin' || section === 'staff-login') {
      pageTitle = `${s.staff_login_title} · ${base}`;
    }
    document.title = pageTitle;
  }, [section, param, s, events, venues, notices]);

  if (!section) return <HomePage />;
  if (section === 'events') {
    return param ? <EventDetailPage eventId={decodeURIComponent(param)} /> : <EventsPage />;
  }
  if (section === 'venues') {
    return param ? <VenueDetailPage venueId={decodeURIComponent(param)} /> : <VenuesPage />;
  }
  if (section === 'notices') {
    return param ? <NoticeDetailPage noticeId={decodeURIComponent(param)} /> : <NoticesPage />;
  }
  if (section === 'gallery') return <GalleryPage />;
  if (section === 'lost-found') return <LostFoundPage />;
  if (section === 'accommodation') return <AccommodationPage />;
  if (section === 'help') return <HelpPage />;
  if (section === 'messages') return <MessagesPage />;
  if (section === 'committee') return <CommitteePage />;
  if (section === 'rules-info') return <RulesInfoPage />;
  if (section === 'about') return <AboutPage />;
  if (section === 'settings') return <SettingsPage />;
  if (section === 'privacy') return <PrivacyPage />;
  if (section === 'admin' || section === 'staff-login') return <AdminPage />;

  return <HomePage />;
}

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <RouteView />
      </Layout>
    </AppProvider>
  );
}
