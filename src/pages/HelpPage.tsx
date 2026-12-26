import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Mail,
  Phone,
  Shield,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BHU_EMERGENCY_GROUPS, FAQ_ITEMS } from '../data/staticContent';
import { safeMailtoHref, safeTelHref } from '../utils/helpers';
import { PageTopBar, SectionHeader } from '../components/ui';

export function HelpPage() {
  const { navigate, officialContent, emergencyContacts, prefs, s } = useApp();
  const contacts = officialContent.contacts || [];
  const faqs = FAQ_ITEMS[prefs.lang] || FAQ_ITEMS.en;

  const quickLinks = [
    { path: '/settings', label: s.tile_settings, sub: s.tile_settings_sub },
    { path: '/committee', label: s.tile_committee, sub: s.tile_committee_sub },
    { path: '/rules-info', label: s.tile_rules_info, sub: s.tile_rules_info_sub },
    { path: '/about', label: s.tile_about, sub: s.tile_about_sub },
    { path: '/accommodation', label: s.tile_accommodation, sub: s.tile_accommodation_sub },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <PageTopBar title={s.nav_help} />

      {/* Quick links */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {quickLinks.map((q) => (
          <button
            key={q.path}
            type="button"
            onClick={() => navigate(q.path)}
            className="group text-left bg-bhu-ivory border border-bhu-sand-border rounded px-4 py-3.5 flex items-center justify-between gap-2 hover:border-bhu-gold hover:bg-white transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="min-w-0">
              <div className="text-sm font-bold text-bhu-ink group-hover:text-bhu-maroon transition-colors">
                {q.label}
              </div>
              <div className="text-xs text-bhu-ink-muted truncate">{q.sub}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-bhu-maroon shrink-0" />
          </button>
        ))}
      </section>

      {/* Official Festival Contacts */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.emergency_contacts_title} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {contacts.map((c, idx) => {
            const tel = safeTelHref(c.phone);
            const mail = safeMailtoHref(c.email, 'Kashi Yuva Mahotsav 2027 Inquiry');
            return (
              <div
                key={`${c.name}-${idx}`}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-bhu-ink">{c.name}</div>
                  <div className="text-xs sm:text-sm text-bhu-ink-muted">{c.role}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tel && (
                    <a
                      href={tel}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-bhu-sand/80 hover:bg-bhu-sand text-bhu-maroon text-sm font-bold tabular-nums"
                    >
                      <Phone className="w-4 h-4 shrink-0" />
                      <span>{c.phone}</span>
                    </a>
                  )}
                  {mail && (
                    <a
                      href={mail}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-bhu-indigo/10 hover:bg-bhu-indigo/15 text-bhu-indigo text-sm font-bold"
                    >
                      <Mail className="w-4 h-4 shrink-0" />
                      <span>{c.email}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 BHU Emergency Groups */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.emergency_bhu_title} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {BHU_EMERGENCY_GROUPS.map((grp) => (
            <div
              key={grp.title}
              className="bg-bhu-ivory border border-bhu-sand-border rounded p-4 flex flex-col gap-2.5"
            >
              <h3 className="font-display text-base font-bold text-bhu-maroon m-0">
                {grp.title}
              </h3>
              <div className="flex flex-wrap gap-2">
                {grp.phones.map((phone) => {
                  const tel = safeTelHref(phone);
                  return (
                    <a
                      key={phone}
                      href={tel}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded bg-status-error-bg/70 hover:bg-status-error-bg text-status-error text-sm font-bold tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{phone}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Additional helpline entries from bundled official_fest_data */}
      {emergencyContacts.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader
            title={prefs.lang === 'hi' ? 'अन्य हेल्पलाइन नंबर' : 'Festival Helpline Directory'}
          />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {[...emergencyContacts]
              .sort((a, b) => a.order - b.order)
              .map((ec) => {
                const tel = safeTelHref(ec.phone);
                return (
                  <div
                    key={ec.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-sm font-semibold text-bhu-ink">{ec.label}</span>
                    {tel ? (
                      <a
                        href={tel}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded text-bhu-maroon text-sm font-bold tabular-nums hover:bg-bhu-sand/60"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{ec.phone}</span>
                      </a>
                    ) : (
                      <span className="text-sm text-bhu-ink-muted tabular-nums">{ec.phone}</span>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* FAQ Accordions */}
      <section className="flex flex-col gap-3">
        <SectionHeader title={s.faq_title} />
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
          {faqs.map((item, idx) => (
            <details key={idx} className="group px-4 sm:px-5 py-1">
              <summary className="list-none flex items-center justify-between gap-3 py-3 cursor-pointer min-h-[48px] font-semibold text-sm sm:text-base text-bhu-ink">
                <span>{item.q}</span>
                <ChevronDown className="w-4 h-4 text-bhu-maroon shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="m-0 pb-4 text-sm text-bhu-ink-muted leading-relaxed">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Staff Login link */}
      <div className="pt-2 border-t border-bhu-sand-border flex items-center justify-between gap-4">
        <span className="text-xs sm:text-sm text-bhu-ink-muted">
          {s.staff_login_desc}
        </span>
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded bg-bhu-ivory border border-bhu-sand-border hover:border-bhu-gold text-sm font-bold text-bhu-indigo shrink-0 cursor-pointer"
        >
          <Shield className="w-4 h-4" />
          <span>{s.staff_login_link}</span>
        </button>
      </div>
    </div>
  );
}
