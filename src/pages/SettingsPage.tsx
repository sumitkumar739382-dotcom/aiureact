import React, { useMemo, useState } from 'react';
import { CalendarPlus, ChevronRight, Globe, Shield, Trash2, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCategory, formatDay } from '../i18n/strings';
import { downloadEventIcs } from '../utils/helpers';
import { Modal, PageTopBar, SectionHeader } from '../components/ui';

export function SettingsPage() {
  const {
    events,
    venueMap,
    contingents,
    prefs,
    s,
    navigate,
    setLanguage,
    toggleSavedEvent,
    setMyContingent,
    showToast,
  } = useApp();

  const [contingentModalOpen, setContingentModalOpen] = useState(false);

  const savedEvents = useMemo(
    () => events.filter((ev) => prefs.savedEventIds.includes(ev.id)),
    [events, prefs.savedEventIds],
  );

  const selectedContingent = useMemo(
    () => contingents.find((c) => c.id === prefs.myContingentId) || null,
    [contingents, prefs.myContingentId],
  );

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <PageTopBar title={s.settings_title} />

      {/* My Schedule */}
      <section className="flex flex-col gap-3">
        <SectionHeader
          title={s.my_schedule_title}
          trailing={savedEvents.length > 0 ? String(savedEvents.length) : undefined}
        />

        {savedEvents.length === 0 ? (
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-6 flex flex-col items-start gap-3">
            <p className="m-0 text-sm sm:text-base text-bhu-ink-muted">{s.no_saved_events}</p>
            <button
              type="button"
              onClick={() => navigate('/events')}
              className="min-h-[44px] px-4 py-2 rounded bg-bhu-maroon text-white text-sm font-bold hover:bg-bhu-maroon-dark cursor-pointer"
            >
              {s.nav_events}
            </button>
          </div>
        ) : (
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {savedEvents.map((ev) => {
              const venue = venueMap.get(ev.venueId);
              const metaParts = [formatCategory(prefs.lang, ev.category)];
              if (ev.day > 0) metaParts.push(formatDay(prefs.lang, ev.day));
              if (ev.startTime) metaParts.push(ev.startTime);
              if (venue?.name) metaParts.push(venue.name);

              return (
                <div
                  key={ev.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <a
                    href={`/events/${encodeURIComponent(ev.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/events/${encodeURIComponent(ev.id)}`);
                    }}
                    className="min-w-0 flex-1"
                  >
                    <div className="font-display text-lg font-bold text-bhu-ink hover:text-bhu-maroon transition-colors">
                      {ev.title}
                    </div>
                    <div className="text-xs sm:text-sm text-bhu-ink-muted tabular-nums">
                      {metaParts.join(' · ')}
                    </div>
                  </a>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        downloadEventIcs(ev, venue?.name || 'Banaras Hindu University, Varanasi');
                        showToast(
                          prefs.lang === 'hi'
                            ? 'कैलेंडर फ़ाइल डाउनलोड हुई'
                            : 'Calendar file downloaded (.ics)',
                          'success',
                        );
                      }}
                      aria-label={s.add_to_calendar}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-bhu-indigo/10 hover:bg-bhu-indigo/15 text-bhu-indigo text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      <span>.ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSavedEvent(ev.id)}
                      aria-label={s.remove_from_schedule}
                      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded text-status-error hover:bg-status-error-bg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Preferences */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.nav_settings} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {/* Language */}
          <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-bhu-maroon shrink-0" />
              <span className="font-bold text-sm sm:text-base text-bhu-ink">
                {s.language_setting}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={prefs.lang === 'en'}
                onClick={() => setLanguage('en')}
                className={`min-h-[40px] px-4 py-1.5 rounded text-sm font-bold border transition-colors cursor-pointer ${
                  prefs.lang === 'en'
                    ? 'bg-bhu-maroon text-white border-bhu-maroon'
                    : 'bg-white text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={prefs.lang === 'hi'}
                onClick={() => setLanguage('hi')}
                className={`min-h-[40px] px-4 py-1.5 rounded text-sm font-bold border transition-colors cursor-pointer ${
                  prefs.lang === 'hi'
                    ? 'bg-bhu-maroon text-white border-bhu-maroon'
                    : 'bg-white text-bhu-ink border-bhu-sand-border hover:border-bhu-gold'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {/* Contingent */}
          <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Users className="w-5 h-5 text-bhu-maroon shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base text-bhu-ink">
                  {s.contingent_setting}
                </div>
                <div className="text-xs sm:text-sm text-bhu-ink-muted truncate">
                  {selectedContingent
                    ? `${selectedContingent.universityName} · ${selectedContingent.state}`
                    : s.not_selected}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setContingentModalOpen(true)}
              className="min-h-[40px] px-4 py-1.5 rounded bg-white border border-bhu-sand-border hover:border-bhu-gold text-sm font-bold text-bhu-maroon cursor-pointer"
            >
              {selectedContingent ? 'Change' : 'Select'}
            </button>
          </div>
        </div>
      </section>

      {/* Quick Festival Access */}
      <section className="bg-bhu-sand/55 border border-bhu-sand-border rounded p-5 flex flex-col gap-1">
        <h2 className="font-display text-lg font-bold text-bhu-maroon m-0">
          {s.install_card_title}
        </h2>
        <p className="m-0 text-sm text-bhu-ink-muted">{s.install_card_sub}</p>
      </section>

      {/* Links */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
        {[
          { path: '/privacy', label: s.privacy_policy_title },
          { path: '/about', label: s.tile_about },
          { path: '/admin', label: s.staff_login_link, icon: true },
        ].map((lnk) => (
          <button
            key={lnk.path}
            type="button"
            onClick={() => navigate(lnk.path)}
            className="w-full text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-bhu-sand/35 transition-colors cursor-pointer min-h-[52px]"
          >
            <span className="inline-flex items-center gap-2.5 font-semibold text-sm sm:text-base text-bhu-ink">
              {lnk.icon && <Shield className="w-4 h-4 text-bhu-indigo" />}
              <span>{lnk.label}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-bhu-ink-muted" />
          </button>
        ))}
      </section>

      <Modal
        open={contingentModalOpen}
        onClose={() => setContingentModalOpen(false)}
        title={s.contingent_setting}
      >
        {contingents.length === 0 ? (
          <p className="m-0 text-sm text-bhu-ink-muted leading-relaxed">
            {prefs.lang === 'hi'
              ? 'विश्वविद्यालय दलों की सूची अभी प्रकाशित नहीं हुई है।'
              : 'The participating university contingent list will appear here once published.'}
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-bhu-sand-border max-h-[50vh] overflow-y-auto">
            {contingents.map((c) => {
              const active = prefs.myContingentId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setMyContingent(active ? '' : c.id);
                    setContingentModalOpen(false);
                  }}
                  className={`text-left py-3 px-2 flex flex-col gap-0.5 cursor-pointer hover:bg-bhu-sand/40 ${
                    active ? 'bg-bhu-maroon-container/50' : ''
                  }`}
                >
                  <span className="font-bold text-sm text-bhu-ink">{c.universityName}</span>
                  <span className="text-xs text-bhu-ink-muted">{c.state}</span>
                </button>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}
