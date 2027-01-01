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

  const savedCount = events.filter((ev) => prefs.savedEventIds.includes(ev.id)).length;

  return (
    <div className="stack-md">
      <div onClick={handleStaffPortalTap}>
        <PageBanner
          title={s.settings_title}
          subtitle={s.settings_banner_sub}
          kicker={s.date_pill}
          image="/images/img_cultural_music_dance.webp"
          tone="ganga"
        />
      </div>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title={s.my_schedule_title} count={String(savedCount)} />
        <p className="m-0 text-sm muted-text">
          {savedCount === 0
            ? s.no_saved_events
            : `You have ${savedCount} saved ${savedCount === 1 ? 'event' : 'events'}. View and manage them on the dedicated day-wise schedule page.`}
        </p>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/schedule')}
          >
            <BookmarkCheck size={15} aria-hidden="true" />
            Open My Schedule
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
            <h2 className="m-0 font-display text-base">Appearance</h2>
          </div>
        </div>
        <div className="row-wrap" role="group" aria-label="Select theme">
          <button
            type="button"
            className={(prefs.theme ?? 'system') === 'system' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('system')}
            aria-pressed={(prefs.theme ?? 'system') === 'system'}
          >
            <Monitor size={14} aria-hidden="true" />
            System
          </button>
          <button
            type="button"
            className={prefs.theme === 'light' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('light')}
            aria-pressed={prefs.theme === 'light'}
          >
            <Sun size={14} aria-hidden="true" />
            Light
          </button>
          <button
            type="button"
            className={prefs.theme === 'dark' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            onClick={() => setTheme('dark')}
            aria-pressed={prefs.theme === 'dark'}
          >
            <Moon size={14} aria-hidden="true" />
            Dark
          </button>
        </div>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <div className="row-center">
            <Database size={17} className="text-primary" aria-hidden="true" />
            <h2 className="m-0 font-display text-base">Storage &amp; Offline Cache</h2>
          </div>
          <span className={consent?.offlineCache ? 'pill pill-saffron-solid' : 'pill pill-neutral'}>
            {consent === null
              ? 'Not Set'
              : consent.status === 'accepted'
                ? 'Accepted'
                : consent.status === 'essential'
                  ? 'Essential Only'
                  : 'Custom'}
          </span>
        </div>
        <p className="m-0 text-xs muted-text">
          {`Cached items: ${cacheStats.entries} (${formatBytes(cacheStats.approxBytes)})`}
          {cacheStats.snapshotUpdatedAt
            ? ` · Last synced: ${new Date(cacheStats.snapshotUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ''}
        </p>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setConsentModalOpen(true)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            Manage Preferences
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
                showToast('Data and cache refreshed.', 'success');
              } finally {
                setRefreshingCache(false);
              }
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh Cache
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => void clearOptionalCaches()}
          >
            <Trash2 size={14} aria-hidden="true" />
            Clear Cache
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
