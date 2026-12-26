import { Mail, Phone, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BHU_EMERGENCY_GROUPS, FAQ_ITEMS } from '../data/staticContent';
import { safeMailtoHref, safeTelHref } from '../utils/helpers';
import { PageTopBar, SectionHeader } from '../components/ui';

export function HelpPage() {
  const { s, officialContent, emergencyContacts, prefs, staff, navigate } = useApp();
  const contacts = officialContent?.contacts || [];
  const faqs = FAQ_ITEMS[prefs.lang] || FAQ_ITEMS.en;

  return (
    <div className="stack-lg">
      <PageTopBar title={s.nav_help} showBack={false} />

      <button
        type="button"
        className="fest-card fest-card-clickable fest-card-primary fest-card-pad row-between text-left w-full"
        onClick={() => navigate('/settings')}
      >
        <div className="stack-xs">
          <div className="font-bold text-base">{s.settings_title}</div>
          <div className="muted-text text-xs">{s.tile_settings_sub}</div>
        </div>
        <span className="pill pill-primary">{s.view_details}</span>
      </button>

      <div className="grid-2">
        <button type="button" className="btn btn-outline btn-full" onClick={() => navigate('/committee')}>
          {s.tile_committee}
        </button>
        <button type="button" className="btn btn-outline btn-full" onClick={() => navigate('/rules-info')}>
          {s.tile_rules_info}
        </button>
        <button type="button" className="btn btn-outline btn-full" onClick={() => navigate('/about')}>
          {s.tile_about}
        </button>
        <button type="button" className="btn btn-outline btn-full" onClick={() => navigate('/accommodation')}>
          {s.tile_accommodation}
        </button>
      </div>

      <section className="stack-sm">
        <SectionHeader title={s.emergency_contacts_title} />
        <div className="stack-sm">
          {contacts.length > 0
            ? contacts.map((c) => (
                <div key={`${c.name}-${c.role}`} className="fest-card fest-card-pad row-between-wrap">
                  <div className="stack-xs min-w-0">
                    <div className="font-bold">{c.name}</div>
                    <div className="text-xs muted-text">{c.role}</div>
                    {c.phone ? (
                      <div className="text-danger font-semibold text-sm">{c.phone}</div>
                    ) : c.email ? (
                      <div className="text-primary font-semibold text-sm">{c.email}</div>
                    ) : null}
                  </div>
                  {c.phone ? (
                    <a href={safeTelHref(c.phone)} className="btn btn-danger btn-sm">
                      <Phone size={15} aria-hidden="true" />
                      {s.call_now}
                    </a>
                  ) : c.email ? (
                    <a
                      href={safeMailtoHref(c.email, s.welcome_title)}
                      className="btn btn-outline btn-sm"
                    >
                      <Mail size={15} aria-hidden="true" />
                      {s.email_now}
                    </a>
                  ) : null}
                </div>
              ))
            : emergencyContacts.map((ec) => (
                <div key={ec.id} className="fest-card fest-card-pad row-between-wrap">
                  <div className="stack-xs">
                    <div className="font-bold">{ec.label}</div>
                    <div className="text-danger font-semibold text-sm">{ec.phone}</div>
                  </div>
                  <a href={safeTelHref(ec.phone)} className="btn btn-danger btn-sm">
                    <Phone size={15} aria-hidden="true" />
                    {s.call_now}
                  </a>
                </div>
              ))}
        </div>
      </section>

      <section className="fest-card fest-card-alert fest-card-pad stack-sm">
        <SectionHeader
          title={s.emergency_bhu_title}
          icon={<ShieldAlert size={18} aria-hidden="true" />}
        />
        <div className="stack-sm">
          {BHU_EMERGENCY_GROUPS.map((g) => (
            <div key={g.title} className="fest-card fest-card-pad stack-xs">
              <div className="font-bold text-sm">{g.title}</div>
              <div className="chip-row">
                {g.phones.map((num) => (
                  <a key={num} href={safeTelHref(num)} className="btn btn-danger btn-sm">
                    <Phone size={14} aria-hidden="true" />
                    {num}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="stack-sm">
        <SectionHeader title={s.faq_title} />
        <div className="stack-sm">
          {faqs.map((item) => (
            <details key={item.q} className="accordion-item">
              <summary className="accordion-summary">
                <span>{item.q}</span>
              </summary>
              <div className="accordion-body text-sm leading-relaxed muted-text prose-measure">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>

      <div className="row-wrap">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => navigate('/admin')}
        >
          {staff ? `${s.tile_admin} (${staff.role})` : s.staff_login_link}
        </button>
      </div>
    </div>
  );
}
