import { useState } from 'react';
import { Calendar, Database, RefreshCw, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDay } from '../i18n/strings';
import { formatBytes } from '../services/storageConsent';
import { downloadEventIcs } from '../utils/helpers';
import { InstallCard, Modal, PageBanner, SectionHeader } from '../components/ui';

export function SettingsPage() {
  const {
    s,
    events,
    venues,
    contingents,
    prefs,
    setLanguage,
    toggleSavedEvent,
    setMyContingentId,
    navigate,
    staff,
    consent,
    setConsentModalOpen,
    cacheStats,
    refreshCacheStats,
    refreshRemoteData,
    clearOptionalCaches,
    showToast,
  } = useApp();

  const [refreshingCache, setRefreshingCache] = useState(false);
  const isHi = prefs.lang === 'hi';

  const [pickerOpen, setPickerOpen] = useState(false);
  const [contingentSearch, setContingentSearch] = useState('');

  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const savedEvents = events.filter((ev) => prefs.savedEventIds.includes(ev.id));
  const myContingent = contingents.find((c) => c.id === prefs.myContingentId) || null;

  const q = contingentSearch.trim().toLowerCase();
  const filteredContingents = contingents.filter(
    (c) => !q || `${c.universityName} ${c.state}`.toLowerCase().includes(q),
  );

  return (
    <div className="stack-md">
      <PageBanner
        title={s.settings_title}
        subtitle={s.settings_banner_sub}
        kicker={s.date_pill}
        image="/images/img_cultural_music_dance.webp"
        tone="ganga"
      />

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title={s.my_schedule_title} count={String(savedEvents.length)} />
        {savedEvents.length === 0 ? (
          <div className="fest-card fest-card-muted empty-state stack-sm">
            <p className="m-0 muted-text">{s.empty_results}</p>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/events')}
              >
                {s.nav_events}
              </button>
            </div>
          </div>
        ) : (
          <div className="stack-sm">
            {savedEvents.map((ev) => {
              const vName = venueMap.get(ev.venueId)?.name || s.to_be_announced;
              const dayText = ev.day > 0 ? formatDay(prefs.lang, ev.day) : s.to_be_announced;
              return (
                <div key={ev.id} className="fest-card fest-card-muted fest-card-pad row-between">
                  <button
                    type="button"
                    className="stack-xs flex-1 text-left btn-ghost"
                    onClick={() => navigate(`/events/${encodeURIComponent(ev.id)}`)}
                  >
                    <div className="font-bold text-sm">
                      {prefs.lang === 'hi' && ev.hindiName ? ev.hindiName : ev.title}
                    </div>
                    <div className="text-xs muted-text">
                      {[dayText, ev.startTime || s.to_be_announced, vName].join(' · ')}
                    </div>
                  </button>
                  <div className="row-center">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={s.add_to_calendar}
                      onClick={() => downloadEventIcs(ev, vName)}
                    >
                      <Calendar size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={s.remove_from_schedule}
                      onClick={() => toggleSavedEvent(ev.id)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="fest-card fest-card-pad stack-md">
        <div className="stack-xs">
          <div className="field-label">{s.language_setting}</div>
          <div className="chip-row" role="group" aria-label={s.language_setting}>
            <button
              type="button"
              className={prefs.lang === 'en' ? 'chip active' : 'chip'}
              aria-pressed={prefs.lang === 'en'}
              onClick={() => setLanguage('en')}
            >
              English
            </button>
            <button
              type="button"
              className={prefs.lang === 'hi' ? 'chip active' : 'chip'}
              aria-pressed={prefs.lang === 'hi'}
              onClick={() => setLanguage('hi')}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <div className="divider" />

        <div className="stack-xs">
          <div className="field-label">{s.contingent_setting}</div>
          <div>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setPickerOpen(true)}
            >
              {myContingent
                ? `${myContingent.universityName} (${myContingent.state})`
                : s.not_selected}
            </button>
          </div>
        </div>
      </section>

      <InstallCard compact />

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
        <a href="/admin" className="btn btn-secondary btn-sm">
          {staff ? s.tile_admin : s.staff_login_link}
        </a>
      </div>

      <Modal
        open={pickerOpen}
        title={s.contingent_setting}
        onClose={() => setPickerOpen(false)}
      >
        <div className="search-box">
          <label htmlFor="contingent-search" className="sr-only">
            {s.contingent_setting}
          </label>
          <span className="search-box-icon" aria-hidden="true">
            <Search size={17} />
          </span>
          <input
            id="contingent-search"
            type="search"
            className="input-field"
            placeholder="Search university or state..."
            value={contingentSearch}
            onChange={(e) => setContingentSearch(e.target.value)}
          />
        </div>
        <div className="stack-xs">
          <button
            type="button"
            className="fest-card fest-card-clickable fest-card-pad text-left w-full"
            onClick={() => {
              setMyContingentId('');
              setPickerOpen(false);
            }}
          >
            {s.not_selected}
          </button>
          {filteredContingents.map((c) => (
            <button
              key={c.id}
              type="button"
              className="fest-card fest-card-clickable fest-card-pad text-left w-full stack-xs"
              onClick={() => {
                setMyContingentId(c.id);
                setPickerOpen(false);
              }}
            >
              <div className="font-bold text-sm">{c.universityName}</div>
              <div className="text-xs muted-text">{c.state}</div>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
