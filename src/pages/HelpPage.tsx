import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronRight,
  Copy,
  Gavel,
  Info,
  Mail,
  MessageSquarePlus,
  Phone,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { TURNSTILE_SITE_KEY } from '../config';
import { useApp } from '../context/AppContext';
import { FAQ_ITEMS } from '../data/staticContent';
import { isSupabaseConfigured, isTurnstileConfigured, submitHelpQuery } from '../services/api';
import {
  OFFLINE_SAVED_NOTICE,
  enqueueOfflineItem,
  generateClientRequestId,
  isLikelyOfflineError,
} from '../services/offlineQueue';
import type { HelpQueryItem } from '../types';
import { safeMailtoHref, safeTelHref } from '../utils/helpers';
import { EmergencyNumbersSection } from '../components/EmergencyNumbersSection';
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
  const { s, officialContent, emergencyContacts, isOnline, navigate, showToast } = useApp();
  const contacts = officialContent?.contacts || [];
  const faqs = FAQ_ITEMS.en;

  const handleCopyPhone = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      showToast(`Copied ${num}`, 'success');
    } catch {
      showToast(`Number: ${num}`, 'info');
    }
  };

  const [qCategory, setQCategory] = useState<HelpQueryItem['category']>('other');
  const [qName, setQName] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qUniversity, setQUniversity] = useState('');
  const [qMessage, setQMessage] = useState('');
  const [qSubmitting, setQSubmitting] = useState(false);
  const [qError, setQError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const mountTurnstile = useCallback(() => {
    if (!isTurnstileConfigured() || !isSupabaseConfigured()) return;
    if (window.turnstile && turnstileRef.current && !widgetIdRef.current) {
      widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
      return;
    }
    if (!document.querySelector('script[data-turnstile="1"]')) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = '1';
      script.onload = () => {
        if (window.turnstile && turnstileRef.current && !widgetIdRef.current) {
          widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
            sitekey: TURNSTILE_SITE_KEY,
            callback: (token: string) => setTurnstileToken(token),
            'expired-callback': () => setTurnstileToken(''),
            'error-callback': () => setTurnstileToken(''),
          });
        }
      };
      document.head.appendChild(script);
    }
  }, []);

  useEffect(() => {
    mountTurnstile();
    return () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [mountTurnstile]);

  const handleSubmitQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError('');
    if (!qName.trim()) {
      setQError('Please enter your name.');
      return;
    }
    if (!qUniversity.trim()) {
      setQError('Please enter your university name.');
      return;
    }
    if (!qPhone.trim() || qPhone.replace(/[^0-9]/g, '').length < 6) {
      setQError('Please enter a valid contact number.');
      return;
    }
    if (qMessage.trim().length < 5) {
      setQError('Please write your question (at least 5 characters).');
      return;
    }
    const cleanName = qName.trim();
    const cleanPhone = qPhone.trim();
    const cleanUniv = qUniversity.trim();
    const cleanMsg = qMessage.trim();
    const clientRequestId = generateClientRequestId();

    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'help_query',
        label: `Helpdesk query — ${cleanName}`,
        clientRequestId,
        payload: {
          category: qCategory,
          name: cleanName,
          phone: cleanPhone,
          university: cleanUniv,
          message: cleanMsg,
        },
      });
      setQName('');
      setQPhone('');
      setQUniversity('');
      setQMessage('');
      setTurnstileToken('');
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };

    if (!isOnline) {
      setQSubmitting(true);
      try {
        await saveOffline();
      } catch (err) {
        setQError(err instanceof Error ? err.message : 'Could not save query offline.');
      } finally {
        setQSubmitting(false);
      }
      return;
    }

    if (!turnstileToken) {
      setQError('Please complete the security check.');
      return;
    }
    setQSubmitting(true);
    try {
      const res = await submitHelpQuery({
        category: qCategory,
        name: cleanName,
        phone: cleanPhone,
        university: cleanUniv,
        message: cleanMsg,
        turnstileToken,
        clientRequestId,
      });
      setQName('');
      setQPhone('');
      setQUniversity('');
      setQMessage('');
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.reset) {
        window.turnstile.reset(widgetIdRef.current);
      }
      showToast(
        res.duplicate
          ? 'Your question was already received earlier.'
          : 'Your question has been sent to the organisers.',
        'success',
      );
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through to show original error
        }
      }
      setQError(err instanceof Error ? err.message : 'Could not submit your question.');
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.reset) {
        window.turnstile.reset(widgetIdRef.current);
      }
    } finally {
      setQSubmitting(false);
    }
  };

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

      <section className="stack-sm" aria-labelledby="help-festival-contacts-heading">
        <div className="section-header">
          <h2 id="help-festival-contacts-heading" className="section-title">Festival Contacts</h2>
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
                          <>
                            <a
                              href={callHref}
                              className="contact-action-btn contact-action-call"
                              aria-label={`Call ${c.name} at ${c.phone}`}
                            >
                              <Phone size={15} aria-hidden="true" />
                              <span>Call</span>
                            </a>
                            <button
                              type="button"
                              className="contact-action-btn"
                              aria-label={`Copy phone number for ${c.name}`}
                              onClick={() => void handleCopyPhone(c.phone || '')}
                            >
                              <Copy size={15} aria-hidden="true" />
                              <span>Copy</span>
                            </button>
                          </>
                        ) : null}
                        {mailHref ? (
                          <a
                            href={mailHref}
                            className="contact-action-btn"
                            aria-label={`${s.email_now}: ${c.name}`}
                            title={s.email_now}
                          >
                            <Mail size={15} aria-hidden="true" />
                            <span>Mail</span>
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
                      className="contact-action-btn contact-action-call"
                      aria-label={`Call ${ec.label} at ${ec.phone}`}
                    >
                      <Phone size={15} aria-hidden="true" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      className="contact-action-btn"
                      aria-label={`Copy phone number for ${ec.label}`}
                      onClick={() => void handleCopyPhone(ec.phone)}
                    >
                      <Copy size={15} aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                </article>
              ))}
        </div>
      </section>

      {isSupabaseConfigured() && isTurnstileConfigured() ? (
        <section className="stack-sm">
          <div className="section-header">
            <h2 className="section-title row-center">
              <MessageSquarePlus size={18} aria-hidden="true" />
              Participant Helpdesk / Ask a Question
            </h2>
          </div>
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSubmitQuery} noValidate>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="hq-category" className="field-label">Topic</label>
                <select
                  id="hq-category"
                  className="input-field"
                  value={qCategory}
                  onChange={(e) => setQCategory(e.target.value as HelpQueryItem['category'])}
                >
                  <option value="accommodation">Accommodation</option>
                  <option value="schedule">Schedule / Events</option>
                  <option value="venue">Venue / Directions</option>
                  <option value="transport">Transport</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="field-group flex-1">
                <label htmlFor="hq-name" className="field-label">Your Name *</label>
                <input
                  id="hq-name"
                  type="text"
                  className="input-field"
                  value={qName}
                  onChange={(e) => setQName(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>
            </div>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="hq-univ" className="field-label">University / Contingent *</label>
                <input
                  id="hq-univ"
                  type="text"
                  className="input-field"
                  value={qUniversity}
                  onChange={(e) => setQUniversity(e.target.value)}
                  maxLength={120}
                  required
                />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="hq-phone" className="field-label">Contact No. *</label>
                <input
                  id="hq-phone"
                  type="tel"
                  className="input-field"
                  value={qPhone}
                  onChange={(e) => setQPhone(e.target.value)}
                  maxLength={20}
                  required
                />
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="hq-message" className="field-label">Question / Query *</label>
              <textarea
                id="hq-message"
                className="input-field"
                rows={3}
                value={qMessage}
                onChange={(e) => setQMessage(e.target.value)}
                maxLength={600}
                required
              />
            </div>
            <div ref={turnstileRef} />
            {qError ? (
              <div className="field-error" role="alert">
                {qError}
              </div>
            ) : null}
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={qSubmitting}>
                {qSubmitting ? 'Sending…' : 'Submit Question'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <EmergencyNumbersSection
        headingId="help-emergency-heading"
        onCopyPhone={handleCopyPhone}
      />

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
