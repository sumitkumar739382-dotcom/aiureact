import { useState } from 'react';
import { ChevronRight, Copy, Mail, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OFFICIAL_MESSAGES } from '../data/staticContent';
import { safeMailtoHref } from '../utils/helpers';
import { InfoLine, PageBanner, ResilientImg, SectionHeader } from '../components/ui';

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
        image="/images/venues/venue_swatantrata_bhawan.jpg"
        tone="indigo"
      />
      <SectionHeader title={s.dignitary_messages_heading} count={String(OFFICIAL_MESSAGES.length)} />

      <div className="stack-sm">
        {OFFICIAL_MESSAGES.map((msg) => {
          const expanded = expandedIds.has(msg.id);
          const shown = expanded ? msg.paragraphs : msg.paragraphs.slice(0, 1);
          return (
            <article key={msg.id} className="fest-card fest-card-pad stack-sm">
              <div className="row-start">
                <ResilientImg
                  src={msg.photo}
                  alt={msg.name}
                  className="dignitary-photo"
                  width={80}
                  height={96}
                />
                <div className="stack-xs flex-1">
                  <h2 className="m-0 font-display text-base">{msg.name}</h2>
                  <div className="text-sm font-semibold text-primary">{msg.designation}</div>
                  <div className="text-xs muted-text">{msg.organization}</div>
                </div>
              </div>
              <div className="stack-xs">
                {shown.map((p, i) => (
                  <p key={i} className="m-0 text-sm leading-relaxed">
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
  const { s, officialContent, filters, setFilters } = useApp();
  const oc = officialContent.organisingCommittee;
  const q = filters.committeeSearch.trim().toLowerCase();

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
  const devs = (officialContent.developerTeam || []).filter(
    (d) => !q || `${d.name} ${d.details}`.toLowerCase().includes(q),
  );

  return (
    <div className="stack-md">
      <PageBanner
        title={s.committee_title}
        subtitle={s.committee_banner_sub}
        kicker={s.date_pill}
        image="/images/venues/venue_k_n_udupa.webp"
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
          <details className="committee-card-accordion" open>
            <summary className="accordion-summary committee-accordion-summary">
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
          <details className="committee-card-accordion" open={Boolean(q)}>
            <summary className="accordion-summary committee-accordion-summary">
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
          <details className="committee-card-accordion" open={Boolean(q)}>
            <summary className="accordion-summary committee-accordion-summary">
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

        {devs.length > 0 ? (
          <details className="committee-card-accordion" open={Boolean(q)}>
            <summary className="accordion-summary committee-accordion-summary">
              <div className="committee-summary-main">
                <span className="committee-summary-title">Developer Team</span>
              </div>
              <span className="committee-chevron-wrap" aria-hidden="true">
                <ChevronRight size={17} />
              </span>
            </summary>
            <div className="committee-accordion-body">
              <ul className="committee-people-grid">
                {devs.map((d) => (
                  <li key={d.name} className="committee-person-item">
                    <span className="committee-person-name">{d.name}</span>
                    {d.details ? (
                      <span className="committee-person-meta">{d.details}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}
      </div>

      {members.length === 0 && core.length === 0 && devs.length === 0 ? (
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
        image="/images/venues/venue_onkar_nath.jpg"
        tone="saffron"
      />

      <section className="fest-card fest-card-primary fest-card-pad stack-sm">
        <SectionHeader title="Cultural Procession" />
        <p className="m-0 text-sm muted-text prose-measure">{oc.culturalProcession.note}</p>
        <div className="chip-row">
          {oc.culturalProcession.types.map((t) => (
            <span key={t} className="pill pill-secondary">
              {t}
            </span>
          ))}
        </div>
        <ul className="bullet-list stack-xs text-sm prose-measure">
          {oc.culturalProcession.rules.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Eligibility Criteria" count={String(oc.eligibility.length)} />
        <ul className="bullet-list stack-xs text-sm prose-measure">
          {oc.eligibility.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Contingent Rules" />
        <InfoLine label="Maximum Contingent Strength" value={oc.contingent.maxStrength} />
        <p className="m-0 text-sm muted-text prose-measure">{oc.contingent.composition}</p>
        <ul className="bullet-list stack-xs text-sm prose-measure">
          {oc.contingent.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Travel, Food & Accommodation" />
        <InfoLine label="ID Card" value={oc.logistics.idCard} />
        <InfoLine label="Travel" value={oc.logistics.travel} />
        <InfoLine label="Food" value={oc.logistics.food} />
        <InfoLine label="Accommodation" value={oc.logistics.accommodation} />
        <InfoLine label="Clothing" value={oc.logistics.clothing} />
        <InfoLine label="Photos" value={oc.logistics.photos} />
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Safety, Medical & Discipline" />
        <ul className="bullet-list stack-xs text-sm prose-measure">
          {oc.safetyAndRules.medical.map((m, i) => (
            <li key={`med-${i}`}>{m}</li>
          ))}
          {oc.safetyAndRules.discipline.map((d, i) => (
            <li key={`disc-${i}`}>{d}</li>
          ))}
        </ul>
        <InfoLine label="Props" value={oc.safetyAndRules.props} />
        <InfoLine label="Disqualification" value={oc.safetyAndRules.disqualification} />
        <InfoLine label="New Items" value={oc.safetyAndRules.newItems} />
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Judgment & Appeals" />
        <ul className="bullet-list stack-xs text-sm prose-measure">
          {oc.judgmentAndAppeals.map((j, i) => (
            <li key={i}>{j}</li>
          ))}
        </ul>
      </section>

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title={s.rules_grace_points_heading} />
        <div className="stack-xs text-sm prose-measure">
          <div className="font-bold">{s.rules_grace_heading}</div>
          <ul className="bullet-list stack-xs">
            <li>{s.rules_grace_15}</li>
            <li>{s.rules_grace_30}</li>
          </ul>
          <div className="font-bold mt-xs">{s.rules_points_heading}</div>
          <ul className="bullet-list stack-xs">
            <li>{s.rules_points_group}</li>
            <li>{s.rules_points_solo}</li>
          </ul>
        </div>
      </section>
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
        image="/images/venues/venue_visual_arts.jpg"
        tone="rani"
      />

      <section className="fest-card fest-card-primary fest-card-pad stack-sm">
        <SectionHeader title={fest.brandName || s.welcome_title} />
        <InfoLine label="Full Name" value={fest.fullName} />
        <InfoLine label="Dates" value={fest.dates.display} />
        <InfoLine label="Host" value={fest.host} />
        <InfoLine label="Organiser" value={fest.organiser} />
        <InfoLine label="Contact Email" value={fest.contactEmail} />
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

      <section className="fest-card fest-card-pad stack-sm">
        <SectionHeader title="Association of Indian Universities (AIU)" />
        <div className="about-card-split">
          <img
            src="/images/about/aiu.webp"
            alt="Association of Indian Universities logo"
            className="about-card-media about-card-logo"
            width={112}
            height={112}
            loading="lazy"
            decoding="async"
          />
          <div className="about-card-copy stack-sm">
            {shownAiu.map((blk, i) => (
              <p key={i} className="m-0 text-sm leading-relaxed prose-measure">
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

      <section className="fest-card fest-card-pad stack-sm">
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
          <div className="about-card-copy stack-sm">
            {shownBhu.map((blk, i) => (
              <p key={i} className="m-0 text-sm leading-relaxed prose-measure">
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
        image="/images/venues/venue_swatantrata_bhawan.jpg"
        tone="indigo"
        showBack
        backFallback="/"
      />
      <article className="fest-card fest-card-pad stack-sm prose-measure">
        <p className="m-0 text-sm leading-relaxed">
          Your saved events (&ldquo;My Schedule&rdquo;) are stored in your browser&apos;s local storage as <strong>Strictly Necessary</strong> data so your bookmarks stay saved across reloads and cache clears, even if you choose &ldquo;Essential Only&rdquo;. Optional local preferences (such as read notices) and offline caches are stored only in your browser when allowed.
        </p>
        <p className="m-0 text-sm leading-relaxed">
          Lost &amp; Found reports are submitted through a Supabase Edge Function protected by Cloudflare Turnstile and rate limiting. Public lost listings omit reporter names and phone numbers; found items and contact details are visible only to authorised staff.
        </p>
        <p className="m-0 text-sm leading-relaxed">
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
