import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronRight, Copy, Mail, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OFFICIAL_MESSAGES } from '../data/staticContent';
import { safeMailtoHref } from '../utils/helpers';
import { InfoLine, PageBanner, ResilientImg, SectionHeader } from '../components/ui';

const DEVELOPER_GITHUB_URLS: Record<string, string> = {
  'Ambuj Singh': 'https://github.com/aj-6396',
  'Sumit Kumar': 'https://github.com/sumitkumar739382-dotcom',
  'Satvik Patwardhan': 'https://github.com/eyekay-gh',
  'Raj Srivastava': 'https://github.com/rajsriv',
};

export function MessagesPage() {
  const { s } = useApp();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const toggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="stack-md">
      <PageBanner
        title={s.messages_title}
        subtitle={s.messages_banner_sub}
        kicker={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="indigo"
      />
      <SectionHeader title={s.dignitary_messages_heading} count={String(OFFICIAL_MESSAGES.length)} />

      <div className="editorial-doc-list">
        {OFFICIAL_MESSAGES.map((msg) => {
          const expanded = expandedIds.has(msg.id);
          const shown = expanded ? msg.paragraphs : msg.paragraphs.slice(0, 1);
          return (
            <article key={msg.id} className="editorial-message-item">
              <header className="editorial-message-header">
                <ResilientImg
                  src={msg.photo}
                  alt={msg.name}
                  className="dignitary-photo editorial-dignitary-photo"
                  width={88}
                  height={108}
                />
                <div className="stack-xs flex-1 min-w-0">
                  <h2 className="editorial-message-name">{msg.name}</h2>
                  <div className="editorial-message-role">{msg.designation}</div>
                  <div className="editorial-message-org">{msg.organization}</div>
                </div>
              </header>
              <div className="editorial-prose prose-measure">
                {shown.map((p, i) => (
                  <p key={i} className="editorial-prose-p">
                    {p}
                  </p>
                ))}
              </div>
              {msg.paragraphs.length > 1 ? (
                <div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => toggle(msg.id)}
                  >
                    {expanded ? s.show_less : s.read_more}
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function CommitteePage() {
  const { s, officialContent, filters, setFilters, navigate } = useApp();
  const oc = officialContent.organisingCommittee;
  const q = filters.committeeSearch.trim().toLowerCase();
  const [openId, setOpenId] = useState<string | null>(null);
  const summaryRefs = useRef<Map<string, HTMLElement>>(new Map());
  const pendingScrollIdRef = useRef<string | null>(null);

  useEffect(() => {
    const id = pendingScrollIdRef.current;
    if (!id) return;
    pendingScrollIdRef.current = null;
    const el = summaryRefs.current.get(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < 0 || rect.bottom > viewportHeight) {
      el.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }, [openId]);

  const setSummaryRef = (id: string) => (el: HTMLElement | null) => {
    if (el) summaryRefs.current.set(id, el);
    else summaryRefs.current.delete(id);
  };

  const handleToggle = (id: string, e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    const willOpen = openId !== id;
    pendingScrollIdRef.current = willOpen ? id : null;
    setOpenId((prev) => (prev === id ? null : id));
  };

  const bearers = [
    oc.patron,
    oc.jointSecretary,
    oc.culturalCoordinator,
    oc.organisingSecretary,
  ].filter(Boolean) as Array<{ name: string; role: string }>;

  const members = (oc.members || []).filter(
    (m) => !q || `${m.name} ${m.role}`.toLowerCase().includes(q),
  );
  const core = (oc.coreCommittee || []).filter(
    (m) => !q || `${m.name} ${m.department} ${m.responsibility}`.toLowerCase().includes(q),
  );
  const venueCommittees = (officialContent.venueCommittees || []).filter((vc) => {
    if (!q) return true;
    const chairText = `${vc.chairperson.name} ${vc.chairperson.department} ${vc.chairperson.role}`;
    const membersText = (vc.members || [])
      .map((m) => `${m.name} ${m.department} ${m.role}`)
      .join(' ');
    return `${vc.venueName} ${vc.eventsNote || ''} ${chairText} ${membersText}`
      .toLowerCase()
      .includes(q);
  });
  const devs = (officialContent.developerTeam || []).filter(
    (d) => !q || d.name.toLowerCase().includes(q),
  );

  return (
    <div className="stack-md">
      <PageBanner
        title={s.committee_title}
        subtitle={s.committee_banner_sub}
        kicker={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="violet"
      />

      <div className="search-box">
        <label htmlFor="committee-search" className="sr-only">
          {s.search_committee_label}
        </label>
        <span className="search-box-icon" aria-hidden="true">
          <Search size={17} />
        </span>
        <input
          id="committee-search"
          type="search"
          className="input-field"
          placeholder={s.search_committee_placeholder}
          value={filters.committeeSearch}
          onChange={(e) => setFilters((f) => ({ ...f, committeeSearch: e.target.value }))}
        />
      </div>

      <div className="committee-accordion-list">
        {!q && bearers.length > 0 ? (
          <details className="committee-card-accordion" open={openId === 'key-office-bearers'}>
            <summary
              ref={setSummaryRef('key-office-bearers')}
              className="accordion-summary committee-accordion-summary"
              aria-expanded={openId === 'key-office-bearers'}
              onClick={(e) => handleToggle('key-office-bearers', e)}
            >
              <div className="committee-summary-main">
                <span className="committee-summary-title">Key Office Bearers</span>
                {oc.organisingSecretary ? (
                  <span className="committee-chair-pill">
                    <span className="committee-chair-label">Organising Secretary:</span>
                    <span>{oc.organisingSecretary.name}</span>
                  </span>
                ) : null}
              </div>
              <span className="committee-chevron-wrap" aria-hidden="true">
                <ChevronRight size={17} />
              </span>
            </summary>
            <div className="committee-accordion-body">
              <ul className="committee-people-grid">
                {bearers.map((b) => (
                  <li key={`${b.name}-${b.role}`} className="committee-person-item">
                    <span className="committee-person-name">{b.name}</span>
                    <span className="committee-person-meta">{b.role}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}

        {members.length > 0 ? (
          <details className="committee-card-accordion" open={openId === 'organising-committee'}>
            <summary
              ref={setSummaryRef('organising-committee')}
              className="accordion-summary committee-accordion-summary"
              aria-expanded={openId === 'organising-committee'}
              onClick={(e) => handleToggle('organising-committee', e)}
            >
              <div className="committee-summary-main">
                <span className="committee-summary-title">Organising Committee Members</span>
              </div>
              <span className="committee-chevron-wrap" aria-hidden="true">
                <ChevronRight size={17} />
              </span>
            </summary>
            <div className="committee-accordion-body">
              <ul className="committee-people-grid">
                {members.map((m) => (
                  <li key={`${m.name}-${m.role}`} className="committee-person-item">
                    <span className="committee-person-name">{m.name}</span>
                    <span className="committee-person-meta">{m.role}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}

        {core.length > 0 ? (
          <details className="committee-card-accordion" open={openId === 'core-committee'}>
            <summary
              ref={setSummaryRef('core-committee')}
              className="accordion-summary committee-accordion-summary"
              aria-expanded={openId === 'core-committee'}
              onClick={(e) => handleToggle('core-committee', e)}
            >
              <div className="committee-summary-main">
                <span className="committee-summary-title">Core Committee</span>
              </div>
              <span className="committee-chevron-wrap" aria-hidden="true">
                <ChevronRight size={17} />
              </span>
            </summary>
            <div className="committee-accordion-body">
              <ul className="committee-people-grid">
                {core.map((m) => (
                  <li key={`${m.name}-${m.department}`} className="committee-person-item">
                    <span className="committee-person-name">{m.name}</span>
                    {m.responsibility ? (
                      <span className="committee-chair-pill">{m.responsibility}</span>
                    ) : null}
                    {m.department ? (
                      <span className="committee-person-meta">{m.department}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}

        {venueCommittees.length > 0 ? (
          <section className="stack-sm venue-committees-section" aria-labelledby="venue-committees-heading">
            <div className="section-header">
              <div className="stack-xs">
                <h2 id="venue-committees-heading" className="section-header-title">
                  Venue Committees
                </h2>
              </div>
              <span className="pill pill-primary">{venueCommittees.length}</span>
            </div>
            <div className="committee-accordion-list">
              {venueCommittees.map((vc) => {
                const venueHref = `/venues/${encodeURIComponent(vc.venueId)}`;
                const panelId = `venue-${vc.venueId}`;
                const isOpen = openId === panelId;
                return (
                  <details key={vc.venueId} className="committee-card-accordion" open={isOpen}>
                    <summary
                      ref={setSummaryRef(panelId)}
                      className="accordion-summary committee-accordion-summary"
                      aria-expanded={isOpen}
                      onClick={(e) => handleToggle(panelId, e)}
                    >
                      <div className="committee-summary-main">
                        <span className="committee-summary-title">{vc.venueName}</span>
                        {vc.eventsNote ? (
                          <span className="committee-person-meta">{vc.eventsNote}</span>
                        ) : null}
                        <span className="committee-chair-pill">
                          <span className="committee-chair-label">{vc.chairperson.role}:</span>
                          <span>{vc.chairperson.name}</span>
                        </span>
                      </div>
                      <span className="committee-chevron-wrap" aria-hidden="true">
                        <ChevronRight size={17} />
                      </span>
                    </summary>
                    <div className="committee-accordion-body stack-sm">
                      <div className="venue-committee-top">
                        <a
                          href={venueHref}
                          className="btn btn-outline btn-sm venue-committee-link"
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(venueHref);
                          }}
                        >
                          <span>View Venue</span>
                          <ChevronRight size={14} aria-hidden="true" />
                        </a>
                      </div>
                      <div className="venue-committee-chair">
                        <span className="committee-role-tag">{vc.chairperson.role}</span>
                        <span className="committee-person-name">{vc.chairperson.name}</span>
                        <span className="committee-person-meta">{vc.chairperson.department}</span>
                      </div>
                      {vc.members.length > 0 ? (
                        <ul className="committee-people-grid">
                          {vc.members.map((m) => (
                            <li
                              key={`${vc.venueId}-${m.name}-${m.department}-${m.role}`}
                              className="committee-person-item"
                            >
                              <span className="committee-person-name">{m.name}</span>
                              <span className="committee-person-meta">{m.department}</span>
                              <span className="venue-committee-role">{m.role}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        ) : null}

        {devs.length > 0 ? (
          <details className="committee-card-accordion" open={openId === 'developer-team'}>
            <summary
              ref={setSummaryRef('developer-team')}
              className="accordion-summary committee-accordion-summary"
              aria-expanded={openId === 'developer-team'}
              onClick={(e) => handleToggle('developer-team', e)}
            >
              <div className="committee-summary-main">
                <span className="committee-summary-title">Developer Team</span>
              </div>
              <span className="committee-chevron-wrap" aria-hidden="true">
                <ChevronRight size={17} />
              </span>
            </summary>
            <div className="committee-accordion-body">
              <ul className="committee-people-grid">
                {devs.map((d) => {
                  const githubUrl = DEVELOPER_GITHUB_URLS[d.name];
                  return (
                    <li key={d.name} className="committee-person-item">
                      <span className="committee-person-name">
                        {githubUrl ? (
                          <a
                            href={githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dev-name-link"
                          >
                            {d.name}
                          </a>
                        ) : (
                          d.name
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </details>
        ) : null}
      </div>

      {members.length === 0 && core.length === 0 && venueCommittees.length === 0 && devs.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.empty_results}</p>
        </div>
      ) : null}
    </div>
  );
}

export function RulesInfoPage() {
  const { s, officialContent: oc } = useApp();

  return (
    <div className="stack-md">
      <PageBanner
        title={s.rules_info_title}
        subtitle={s.rules_info_banner_sub}
        kicker={s.date_pill}
        image="/images/img_theatre_literary_arts.webp"
        tone="saffron"
      />

      <div className="editorial-doc">
        <section className="editorial-doc-section editorial-doc-highlight">
          <SectionHeader title="Cultural Procession" />
          <p className="editorial-prose-p editorial-prose-muted prose-measure">
            {oc.culturalProcession.note}
          </p>
          <div className="editorial-inline-tags">
            {oc.culturalProcession.types.map((t) => (
              <span key={t} className="editorial-tag">
                {t}
              </span>
            ))}
          </div>
          <ul className="bullet-list editorial-bullet-list prose-measure">
            {oc.culturalProcession.rules.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Eligibility Criteria" count={String(oc.eligibility.length)} />
          <ul className="bullet-list editorial-bullet-list prose-measure">
            {oc.eligibility.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Contingent Rules" />
          <div className="editorial-kv-block prose-measure">
            <InfoLine label="Maximum Contingent Strength" value={oc.contingent.maxStrength} />
          </div>
          <p className="editorial-prose-p editorial-prose-muted prose-measure">
            {oc.contingent.composition}
          </p>
          <ul className="bullet-list editorial-bullet-list prose-measure">
            {oc.contingent.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Travel, Food & Accommodation" />
          <div className="editorial-kv-block prose-measure">
            <InfoLine label="ID Card" value={oc.logistics.idCard} />
            <InfoLine label="Travel" value={oc.logistics.travel} />
            <InfoLine label="Food" value={oc.logistics.food} />
            <InfoLine label="Accommodation" value={oc.logistics.accommodation} />
            <InfoLine label="Clothing" value={oc.logistics.clothing} />
            <InfoLine label="Photos" value={oc.logistics.photos} />
          </div>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Safety, Medical & Discipline" />
          <ul className="bullet-list editorial-bullet-list prose-measure">
            {oc.safetyAndRules.medical.map((m, i) => (
              <li key={`med-${i}`}>{m}</li>
            ))}
            {oc.safetyAndRules.discipline.map((d, i) => (
              <li key={`disc-${i}`}>{d}</li>
            ))}
          </ul>
          <div className="editorial-kv-block prose-measure">
            <InfoLine label="Props" value={oc.safetyAndRules.props} />
            <InfoLine label="Disqualification" value={oc.safetyAndRules.disqualification} />
            <InfoLine label="New Items" value={oc.safetyAndRules.newItems} />
          </div>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Judgment & Appeals" />
          <ul className="bullet-list editorial-bullet-list prose-measure">
            {oc.judgmentAndAppeals.map((j, i) => (
              <li key={i}>{j}</li>
            ))}
          </ul>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title={s.rules_grace_points_heading} />
          <div className="editorial-prose prose-measure">
            <h3 className="editorial-subheading">{s.rules_grace_heading}</h3>
            <ul className="bullet-list editorial-bullet-list">
              <li>{s.rules_grace_15}</li>
              <li>{s.rules_grace_30}</li>
            </ul>
            <h3 className="editorial-subheading">{s.rules_points_heading}</h3>
            <ul className="bullet-list editorial-bullet-list">
              <li>{s.rules_points_group}</li>
              <li>{s.rules_points_solo}</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { s, officialContent, showToast } = useApp();
  const fest = officialContent.festival;
  const committees = officialContent.festCommittees || [];
  const [aiuExpanded, setAiuExpanded] = useState(false);
  const [bhuExpanded, setBhuExpanded] = useState(false);

  const aiuBlocks = officialContent.about.aiu.split('\n\n').filter(Boolean);
  const bhuBlocks = officialContent.about.bhu.split('\n\n').filter(Boolean);
  const shownAiu = aiuExpanded ? aiuBlocks : aiuBlocks.slice(0, 1);
  const shownBhu = bhuExpanded ? bhuBlocks : bhuBlocks.slice(0, 1);

  return (
    <div className="stack-md">
      <PageBanner
        title={s.about_festival_title}
        subtitle={s.about_banner_sub}
        kicker={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="rani"
      />

      <div className="editorial-doc">
        <section className="editorial-doc-section editorial-doc-highlight">
          <SectionHeader title={fest.brandName || s.welcome_title} />
          <div className="editorial-kv-block prose-measure">
            <InfoLine label="Full Name" value={fest.fullName} />
            <InfoLine label="Dates" value={fest.dates.display} />
            <InfoLine label="Host" value={fest.host} />
            <InfoLine label="Organiser" value={fest.organiser} />
            <InfoLine label="Contact Email" value={fest.contactEmail} />
          </div>
          {fest.contactEmail ? (
            <div className="row-wrap">
              <a
                href={safeMailtoHref(fest.contactEmail, fest.brandName || s.welcome_title)}
                className="btn btn-outline btn-sm"
              >
                <Mail size={15} aria-hidden="true" />
                {s.email_now}
              </a>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(fest.contactEmail);
                    showToast(`Copied: ${fest.contactEmail}`, 'success');
                  } catch {
                    showToast(`Email: ${fest.contactEmail}`, 'info');
                  }
                }}
              >
                <Copy size={15} aria-hidden="true" />
                Copy Email
              </button>
            </div>
          ) : null}
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Association of Indian Universities (AIU)" />
          <div className="about-card-split">
            <a
              href="https://aiu.ac.in"
              target="_blank"
              rel="noopener noreferrer"
              className="about-card-media about-card-logo-link"
              aria-label="Visit Association of Indian Universities (AIU) website"
            >
              <img
                src="/images/about/aiu.webp"
                alt="Association of Indian Universities logo"
                className="about-card-logo"
                width={112}
                height={112}
                loading="lazy"
                decoding="async"
              />
            </a>
            <div className="about-card-copy editorial-prose">
              {shownAiu.map((blk, i) => (
                <p key={i} className="editorial-prose-p prose-measure">
                  {blk}
                </p>
              ))}
              {aiuBlocks.length > 1 ? (
                <div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setAiuExpanded((v) => !v)}
                  >
                    {aiuExpanded ? s.show_less : s.read_more}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="editorial-doc-section">
          <SectionHeader title="Banaras Hindu University (BHU)" />
          <div className="about-card-split">
            <img
              src="/images/about/bhu.webp"
              alt="Banaras Hindu University main gate (Lanka Gate), Varanasi"
              className="about-card-media about-card-photo"
              width={1200}
              height={1553}
              loading="lazy"
              decoding="async"
            />
            <div className="about-card-copy editorial-prose">
              {shownBhu.map((blk, i) => (
                <p key={i} className="editorial-prose-p prose-measure">
                  {blk}
                </p>
              ))}
              {bhuBlocks.length > 1 ? (
                <div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setBhuExpanded((v) => !v)}
                  >
                    {bhuExpanded ? s.show_less : s.read_more}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      {committees.length > 0 ? (
        <section className="stack-sm">
          <SectionHeader title="Festival Committees" count={String(committees.length)} />
          <div className="committee-accordion-list">
            {committees.map((c) => (
              <details key={c.name} className="committee-card-accordion">
                <summary className="accordion-summary committee-accordion-summary">
                  <div className="committee-summary-main">
                    <span className="committee-summary-title">{c.name}</span>
                    {c.chairperson ? (
                      <span className="committee-chair-pill">
                        <span className="committee-chair-label">Chairperson:</span>
                        <span>{c.chairperson}</span>
                      </span>
                    ) : null}
                  </div>
                  <span className="committee-chevron-wrap" aria-hidden="true">
                    <ChevronRight size={17} />
                  </span>
                </summary>
                <div className="committee-accordion-body stack-sm">
                  {c.coChairperson ? (
                    <div className="committee-cochair-banner">
                      <span className="committee-role-tag">Co-Chairperson</span>
                      <strong>{c.coChairperson}</strong>
                    </div>
                  ) : null}
                  {c.members.length > 0 ? (
                    <ul className="committee-members-list">
                      {c.members.map((member, idx) => (
                        <li key={`${c.name}-${idx}-${member}`} className="committee-member-item">
                          {member}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="m-0 text-sm muted-text">No additional members listed.</p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function PrivacyPage() {
  const { s } = useApp();
  return (
    <div className="stack-md">
      <PageBanner
        title={s.privacy_policy_title}
        subtitle={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="indigo"
        showBack
        backFallback="/"
      />
      <article className="editorial-doc-section editorial-prose prose-measure">
        <p className="editorial-prose-p">
          Your saved events (&ldquo;My Schedule&rdquo;) are stored in your browser&apos;s local storage as <strong>Strictly Necessary</strong> data so your bookmarks stay saved across reloads and cache clears, even if you choose &ldquo;Essential Only&rdquo;. Optional local preferences (such as read notices) and offline caches are stored only in your browser when allowed.
        </p>
        <p className="editorial-prose-p">
          Lost &amp; Found reports are submitted through a Supabase Edge Function protected by Cloudflare Turnstile and rate limiting. Public lost listings omit reporter names and phone numbers; found items and contact details are visible only to authorised staff.
        </p>
        <p className="editorial-prose-p">
          For privacy requests, email{' '}
          <a href="mailto:youthfest@bhu.ac.in?subject=Privacy%20request" className="text-link">
            youthfest@bhu.ac.in
          </a>
          . Or view the standalone <a href="/privacy.html" className="text-link">privacy.html</a> page.
        </p>
      </article>
    </div>
  );
}
