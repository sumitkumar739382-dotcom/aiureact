import { useState } from 'react';
import { BookmarkCheck, Database, Monitor, Moon, RefreshCw, SlidersHorizontal, Sun, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatBytes } from '../services/storageConsent';
import { InstallCard, PageBanner, SectionHeader } from '../components/ui';

export function SettingsPage() {
  const {
    s,
    events,
    prefs,
    setTheme,
    navigate,
    consent,
    setConsentModalOpen,
    cacheStats,
    refreshCacheStats,
    refreshRemoteData,
    clearOptionalCaches,
    showToast,
    handleStaffPortalTap,
  } = useApp();

  const [refreshingCache, setRefreshingCache] = useState(false);
  const isHi = prefs.lang === 'hi';

  const savedCount = events.filter((ev) => prefs.savedEventIds.includes(ev.id)).length;

  return (
    <div className="stack-md">
      <div onClick={handleStaffPortalTap}>
        <PageBanner
          title={s.settings_title}
          subtitle={s.settings_banner_sub}
          kicker={s.date_pill}
          image="/images/venues/venue_k_n_udupa.webp"
          tone="ganga"
        />
      </div>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title={s.my_schedule_title} count={String(savedCount)} />
        <p className="m-0 text-sm muted-text">
          {savedCount === 0
            ? s.no_saved_events
            : isHi
              ? `आपने ${savedCount} कार्यक्रम सहेजे हैं। उन्हें दिन-वार समय-सारणी में देखें या प्रबंधित करें।`
              : `You have ${savedCount} saved ${savedCount === 1 ? 'event' : 'events'}. View and manage them on the dedicated day-wise schedule page.`}
        </p>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/schedule')}
          >
            <BookmarkCheck size={15} aria-hidden="true" />
            {isHi ? 'मेरी समय-सारणी खोलें' : 'Open My Schedule'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/events')}
          >
            {s.browse_events}
          </button>
        </div>
      </section>

      <InstallCard compact />

      <section className="fest-card fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <div className="row-center">
            <Moon size={17} className="text-primary" aria-hidden="true" />
            <h2 className="m-0 font-display text-base">
              {isHi ? 'थीम और दिखावट' : 'Appearance'}
            </h2>
          </div>
        </div>
        <div className="row-wrap" role="group" aria-label={isHi ? 'थीम चुनें' : 'Select theme'}>
          <button
            type="button"
            className={(prefs.theme ?? 'system') === 'system' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('system')}
            aria-pressed={(prefs.theme ?? 'system') === 'system'}
          >
            <Monitor size={14} aria-hidden="true" />
            {isHi ? 'सिस्टम' : 'System'}
          </button>
          <button
            type="button"
            className={prefs.theme === 'light' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('light')}
            aria-pressed={prefs.theme === 'light'}
          >
            <Sun size={14} aria-hidden="true" />
            {isHi ? 'लाइट' : 'Light'}
          </button>
          <button
            type="button"
            className={prefs.theme === 'dark' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('dark')}
            aria-pressed={prefs.theme === 'dark'}
          >
            <Moon size={14} aria-hidden="true" />
            {isHi ? 'डार्क' : 'Dark'}
          </button>
        </div>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <div className="row-center">
            <Database size={17} className="text-primary" aria-hidden="true" />
            <h2 className="m-0 font-display text-base">
              {isHi ? 'कुकी और ऑफ़लाइन कैश' : 'Storage & Offline Cache'}
            </h2>
          </div>
          <span className={consent?.offlineCache ? 'pill pill-saffron-solid' : 'pill pill-neutral'}>
            {consent === null
              ? isHi
                ? 'सहमति लंबित'
                : 'Not Set'
              : consent.status === 'accepted'
                ? isHi
                  ? 'स्वीकृत'
                  : 'Accepted'
                : consent.status === 'essential'
                  ? isHi
                    ? 'केवल आवश्यक'
                    : 'Essential Only'
                  : isHi
                    ? 'कस्टम'
                    : 'Custom'}
          </span>
        </div>
        <p className="m-0 text-xs muted-text">
          {isHi
            ? `कैश की गई प्रविष्टियाँ: ${cacheStats.entries} (${formatBytes(cacheStats.approxBytes)})`
            : `Cached items: ${cacheStats.entries} (${formatBytes(cacheStats.approxBytes)})`}
          {cacheStats.snapshotUpdatedAt
            ? isHi
              ? ` · अंतिम अपडेट: ${new Date(cacheStats.snapshotUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : ` · Last synced: ${new Date(cacheStats.snapshotUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ''}
        </p>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setConsentModalOpen(true)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            {isHi ? 'प्राथमिकताएँ प्रबंधित करें' : 'Manage Preferences'}
          </button>
          <button
            type="button"
            className={refreshingCache ? 'btn btn-outline btn-sm btn-loading' : 'btn btn-outline btn-sm'}
            disabled={refreshingCache}
            onClick={async () => {
              setRefreshingCache(true);
              try {
                await refreshRemoteData();
                await refreshCacheStats();
                showToast(isHi ? 'डेटा और कैश अपडेट किया गया।' : 'Data and cache refreshed.', 'success');
              } finally {
                setRefreshingCache(false);
              }
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {isHi ? 'कैश रिफ्रेश करें' : 'Refresh Cache'}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => void clearOptionalCaches()}
          >
            <Trash2 size={14} aria-hidden="true" />
            {isHi ? 'कैश साफ़ करें' : 'Clear Cache'}
          </button>
        </div>
      </section>

      <div className="fest-card fest-card-pad row-wrap">
        <a href="/privacy.html" className="btn btn-outline btn-sm">
          {s.privacy_policy_title}
        </a>
        <a href="/about" className="btn btn-outline btn-sm">
          {s.about_festival_title}
        </a>
      </div>
    </div>
  );
}
