import { useState } from 'react';
import {
  Building2,
  ChevronRight,
  Gavel,
  Info,
  Mail,
  Phone,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BHU_EMERGENCY_GROUPS, FAQ_ITEMS } from '../data/staticContent';
import { safeMailtoHref, safeTelHref } from '../utils/helpers';
import { PageBanner } from '../components/ui';

function getInitials(name: string): string {
  const words = String(name || '')
    .replace(/^(prof\.|dr\.|shri|smt\.|mr\.|ms\.|mrs\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'KY';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

const CONTACT_PHOTO_KEYS = new Set(['balalakhendra', 'nityanandtiwari', 'ranjankumarsingh']);

function getContactPhotoSrc(name: string): string | null {
  const key = String(name || '')
    .replace(/^(prof\.|dr\.|shri|smt\.|mr\.|ms\.|mrs\.)\s*/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return CONTACT_PHOTO_KEYS.has(key) ? `/images/contacts/${key}.webp` : null;
}

function ContactAvatar({ name }: { name: string }) {
  const [failed, setFailed] = useState(false);
  const photoSrc = getContactPhotoSrc(name);

  if (photoSrc && !failed) {
    return (
      <div className="contact-avatar contact-avatar-photo">
        <img
          src={photoSrc}
          alt={name}
          className="contact-avatar-img"
          width={44}
          height={44}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="contact-avatar" aria-hidden="true">
      {getInitials(name)}
    </div>
  );
}

export function HelpPage() {
  const { s, officialContent, emergencyContacts, prefs, navigate } = useApp();
  const contacts = officialContent?.contacts || [];
  const faqs = FAQ_ITEMS[prefs.lang] || FAQ_ITEMS.en;

  const quickLinks = [
    { path: '/settings', label: s.settings_title, Icon: Settings },
    { path: '/committee', label: s.tile_committee, Icon: Users },
    { path: '/rules-info', label: s.tile_rules_info, Icon: Gavel },
    { path: '/about', label: s.tile_about, Icon: Info },
    { path: '/accommodation', label: s.tile_accommodation, Icon: Building2 },
  ];

  return (
    <div className="stack-lg">
      <PageBanner
        title={s.nav_help}
        subtitle={s.help_banner_sub}
        kicker={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="maroon"
      />

      <nav className="help-quick-nav" aria-label={s.more_links_heading}>
        {quickLinks.map((lnk) => {
          const Icon = lnk.Icon;
          return (
            <a
              key={lnk.path}
              href={lnk.path}
              className="help-quick-link"
              onClick={(e) => {
                e.preventDefault();
                navigate(lnk.path);
              }}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{lnk.label}</span>
            </a>
          );
        })}
      </nav>

      <section className="stack-sm">
        <div className="section-header">
          <h2 className="section-title">{s.emergency_contacts_title}</h2>
        </div>
        <div className="contact-cards-grid">
          {contacts.length > 0
            ? contacts.map((c) => {
                const callHref = c.phone ? safeTelHref(c.phone) : '';
                const mailHref = c.email ? safeMailtoHref(c.email, s.welcome_title) : '';
                return (
                  <article key={`${c.name}-${c.role}`} className="contact-card">
                    <ContactAvatar name={c.name} />
                    <div className="contact-card-info">
                      <h3 className="contact-card-name">{c.name}</h3>
                      {c.role ? <div className="contact-card-role">{c.role}</div> : null}
                      <div className="contact-card-detail">
                        {c.phone || c.email || s.to_be_announced}
                      </div>
                    </div>
                    {callHref || mailHref ? (
                      <div className="contact-card-actions">
                        {callHref ? (
                          <a
                            href={callHref}
                            className="contact-round-btn contact-round-call"
                            aria-label={`${s.call_now}: ${c.name}`}
                            title={s.call_now}
                          >
                            <Phone size={18} aria-hidden="true" />
                          </a>
                        ) : null}
                        {mailHref ? (
                          <a
                            href={mailHref}
                            className="contact-round-btn contact-round-mail"
                            aria-label={`${s.email_now}: ${c.name}`}
                            title={s.email_now}
                          >
                            <Mail size={18} aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })
            : emergencyContacts.map((ec) => (
                <article key={ec.id} className="contact-card">
                  <div className="contact-avatar contact-avatar-alert" aria-hidden="true">
                    <Shield size={18} />
                  </div>
                  <div className="contact-card-info">
                    <h3 className="contact-card-name">{ec.label}</h3>
                    <div className="contact-card-detail text-danger font-semibold">{ec.phone}</div>
                  </div>
                  <div className="contact-card-actions">
                    <a
                      href={safeTelHref(ec.phone)}
                      className="contact-round-btn contact-round-call"
                      aria-label={`${s.call_now}: ${ec.label}`}
                      title={s.call_now}
                    >
                      <Phone size={18} aria-hidden="true" />
                    </a>
                  </div>
                </article>
              ))}
        </div>
      </section>

      <section className="stack-sm">
        <div className="section-header">
          <h2 className="section-title">{s.emergency_bhu_title}</h2>
        </div>
        <div className="contact-cards-grid">
          {BHU_EMERGENCY_GROUPS.map((g) => (
            <article key={g.title} className="contact-card contact-card-group">
              <div className="contact-card-info">
                <h3 className="contact-card-name">{g.title}</h3>
                <div className="row-wrap mt-sm">
                  {g.phones.map((num) => (
                    <a
                      key={num}
                      href={safeTelHref(num)}
                      className="btn btn-outline btn-sm emergency-num-link"
                    >
                      <Phone size={14} aria-hidden="true" />
                      {num}
                    </a>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="stack-sm">
        <div className="section-header">
          <h2 className="section-title">{s.faq_title}</h2>
        </div>
        <div className="editorial-list">
          {faqs.map((item) => (
            <details key={item.q} className="accordion-item">
              <summary className="accordion-summary">
                <span>{item.q}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </summary>
              <div className="accordion-body text-sm leading-relaxed muted-text prose-measure">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
