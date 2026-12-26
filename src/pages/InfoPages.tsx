import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OFFICIAL_MESSAGES, getInitials } from '../data/staticContent';
import { Breadcrumb, PageTopBar, SectionHeader } from '../components/ui';

export function MessagesPage() {
  const { s } = useApp();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const toggle = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[{ label: s.nav_home, href: '/' }, { label: s.messages_title }]}
      />
      <PageTopBar title={s.messages_title} />

      <div className="flex flex-col gap-5">
        {OFFICIAL_MESSAGES.map((msg) => {
          const isOpen = Boolean(expanded[msg.id]);
          const shownParagraphs = isOpen ? msg.paragraphs : msg.paragraphs.slice(0, 2);
          const hasMore = msg.paragraphs.length > 2;

          return (
            <article
              key={msg.id}
              className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 sm:p-6 flex flex-col gap-4"
            >
              <div className="flex items-start gap-4">
                {msg.photo ? (
                  <img
                    src={msg.photo}
                    alt={msg.name}
                    loading="lazy"
                    className="w-16 h-16 rounded-full object-cover object-top border border-bhu-gold bg-white shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-14 h-14 rounded-full bg-bhu-maroon text-bhu-gold border border-bhu-gold flex items-center justify-center font-display text-lg font-bold shrink-0"
                  >
                    {getInitials(msg.name)}
                  </div>
                )}
                <div className="min-w-0 flex flex-col gap-0.5">
                  <h2 className="font-display text-xl font-bold text-bhu-ink m-0 leading-snug">
                    {msg.name}
                  </h2>
                  <p className="m-0 text-sm font-semibold text-bhu-maroon">
                    {msg.designation}
                  </p>
                  <p className="m-0 text-xs text-bhu-ink-muted">{msg.organization}</p>
                  {msg.contactLines.length > 0 && (
                    <p className="m-0 text-xs text-bhu-ink-muted tabular-nums">
                      {msg.contactLines.join(' · ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 text-sm sm:text-base text-bhu-ink leading-relaxed">
                {shownParagraphs.map((p, idx) => (
                  <p key={idx} className="m-0">
                    {p}
                  </p>
                ))}
              </div>

              {hasMore && (
                <button
                  type="button"
                  onClick={() => toggle(msg.id)}
                  className="self-start min-h-[44px] text-sm font-bold text-bhu-maroon hover:text-bhu-maroon-dark underline underline-offset-4 cursor-pointer"
                >
                  {isOpen ? s.show_less : s.read_more}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function CommitteePage() {
  const { officialContent, s } = useApp();
  const [query, setQuery] = useState('');

  const org = officialContent.organisingCommittee;
  const leadership = useMemo(() => {
    const list = [
      org.patron,
      org.jointSecretary,
      org.culturalCoordinator,
      org.organisingSecretary,
    ].filter((m): m is { name: string; role: string } => Boolean(m));
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q),
    );
  }, [org, query]);

  const members = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = org.members || [];
    if (!q) return list;
    return list.filter(
      (m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q),
    );
  }, [org.members, query]);

  const core = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = org.coreCommittee || [];
    if (!q) return list;
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.responsibility.toLowerCase().includes(q),
    );
  }, [org.coreCommittee, query]);

  const devs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = officialContent.developerTeam || [];
    if (!q) return list;
    return list.filter(
      (m) => m.name.toLowerCase().includes(q) || m.details.toLowerCase().includes(q),
    );
  }, [officialContent.developerTeam, query]);

  const nothingFound =
    leadership.length === 0 && members.length === 0 && core.length === 0 && devs.length === 0;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_help, href: '/help' },
          { label: s.committee_title },
        ]}
      />
      <PageTopBar title={s.committee_title} />

      <div className="relative">
        <Search className="w-4 h-4 text-bhu-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={s.search_committee_placeholder}
          aria-label={s.search_committee_label}
          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 bg-bhu-ivory border border-bhu-sand-border rounded text-sm sm:text-base text-bhu-ink placeholder:text-bhu-ink-muted/80 focus:outline-none focus:border-bhu-maroon"
        />
      </div>

      {nothingFound ? (
        <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-8 text-center">
          <p className="m-0 text-bhu-ink-muted">{s.empty_results}</p>
        </div>
      ) : (
        <>
          {leadership.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHeader title="Leadership" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {leadership.map((m, idx) => (
                  <div
                    key={`${m.name}-${idx}`}
                    className="bg-bhu-ivory border border-bhu-sand-border rounded p-4 flex flex-col gap-0.5"
                  >
                    <span className="text-xs font-bold text-bhu-maroon">{m.role}</span>
                    <span className="font-display text-lg font-bold text-bhu-ink">{m.name}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {members.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHeader title="Organising Members" trailing={String(members.length)} />
              <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
                {members.map((m, idx) => (
                  <div
                    key={`${m.name}-${idx}`}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <span className="font-bold text-sm sm:text-base text-bhu-ink">{m.name}</span>
                    <span className="text-xs sm:text-sm text-bhu-ink-muted">{m.role}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {core.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHeader title="Core Committee" trailing={String(core.length)} />
              <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
                {core.map((m, idx) => (
                  <div key={`${m.name}-${idx}`} className="px-4 py-3 flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-bold text-sm sm:text-base text-bhu-ink">{m.name}</span>
                      <span className="text-xs font-bold text-bhu-maroon">{m.responsibility}</span>
                    </div>
                    <span className="text-xs text-bhu-ink-muted">{m.department}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {devs.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHeader title="Technical & App Team" trailing={String(devs.length)} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {devs.map((d, idx) => (
                  <div
                    key={`${d.name}-${idx}`}
                    className="bg-bhu-ivory border border-bhu-sand-border rounded p-4 flex flex-col gap-0.5"
                  >
                    <span className="font-bold text-sm sm:text-base text-bhu-ink">{d.name}</span>
                    <span className="text-xs sm:text-sm text-bhu-ink-muted">{d.details}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function RulesInfoPage() {
  const { officialContent, s } = useApp();
  const c = officialContent;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_help, href: '/help' },
          { label: s.rules_info_title },
        ]}
      />
      <PageTopBar title={s.rules_info_title} />

      {/* Cultural Procession */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Cultural Procession" />
        <p className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">
          {c.culturalProcession.note}
        </p>
        {c.culturalProcession.types.length > 0 && (
          <p className="m-0 text-xs sm:text-sm font-semibold text-bhu-maroon">
            {c.culturalProcession.types.join(' · ')}
          </p>
        )}
        <ul className="m-0 pl-5 flex flex-col gap-1.5 text-sm text-bhu-ink leading-relaxed list-disc">
          {c.culturalProcession.rules.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </section>

      {/* Eligibility */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Eligibility" />
        <ul className="m-0 pl-5 flex flex-col gap-1.5 text-sm text-bhu-ink leading-relaxed list-disc">
          {c.eligibility.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </section>

      {/* Contingent Rules */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader
          title="Contingent Rules"
          trailing={`Max ${c.contingent.maxStrength}`}
        />
        <p className="m-0 text-sm sm:text-base text-bhu-ink font-medium leading-relaxed">
          {c.contingent.composition}
        </p>
        <ul className="m-0 pl-5 flex flex-col gap-1.5 text-sm text-bhu-ink leading-relaxed list-disc">
          {c.contingent.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </section>

      {/* Logistics */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Logistics & Stay" />
        <dl className="m-0 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">ID Card</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.idCard}</dd>
          </div>
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">Travel</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.travel}</dd>
          </div>
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">Food</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.food}</dd>
          </div>
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">Accommodation</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.accommodation}</dd>
          </div>
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">Clothing</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.clothing}</dd>
          </div>
          <div>
            <dt className="font-bold text-bhu-maroon text-xs">Photos</dt>
            <dd className="m-0 mt-0.5 text-bhu-ink leading-relaxed">{c.logistics.photos}</dd>
          </div>
        </dl>
      </section>

      {/* Safety, Medical & Discipline */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-4">
        <SectionHeader title="Safety, Medical & Discipline" />
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-bhu-maroon m-0">Medical</h3>
          <ul className="m-0 pl-5 flex flex-col gap-1 text-sm text-bhu-ink leading-relaxed list-disc">
            {c.safetyAndRules.medical.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-bhu-maroon m-0">Discipline</h3>
          <ul className="m-0 pl-5 flex flex-col gap-1 text-sm text-bhu-ink leading-relaxed list-disc">
            {c.safetyAndRules.discipline.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2 border-t border-bhu-sand-border/80">
          <p className="m-0 text-bhu-ink">
            <strong className="text-bhu-maroon">Props: </strong>
            {c.safetyAndRules.props}
          </p>
          <p className="m-0 text-bhu-ink">
            <strong className="text-bhu-maroon">Disqualification: </strong>
            {c.safetyAndRules.disqualification}
          </p>
        </div>
      </section>

      {/* Judgment & Appeals */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Judgment & Appeals" />
        <ul className="m-0 pl-5 flex flex-col gap-1.5 text-sm text-bhu-ink leading-relaxed list-disc">
          {c.judgmentAndAppeals.map((j, i) => (
            <li key={i}>{j}</li>
          ))}
        </ul>
      </section>

      {/* Grace Time & Points */}
      <section className="bg-bhu-sand/60 border border-bhu-sand-border rounded p-5 flex flex-col gap-4">
        <SectionHeader title={s.rules_grace_points_heading} />
        <div className="flex flex-col gap-1.5 text-sm text-bhu-ink">
          <h3 className="text-sm font-bold text-bhu-maroon m-0">{s.rules_grace_heading}</h3>
          <p className="m-0">{s.rules_grace_15}</p>
          <p className="m-0">{s.rules_grace_30}</p>
        </div>
        <div className="flex flex-col gap-1.5 text-sm text-bhu-ink pt-2 border-t border-bhu-sand-border">
          <h3 className="text-sm font-bold text-bhu-maroon m-0">{s.rules_points_heading}</h3>
          <p className="m-0 font-semibold tabular-nums">{s.rules_points_group}</p>
          <p className="m-0 font-semibold tabular-nums">{s.rules_points_solo}</p>
        </div>
      </section>
    </div>
  );
}

export function AboutPage() {
  const { officialContent, s } = useApp();
  const [expandAiu, setExpandAiu] = useState(false);
  const [expandBhu, setExpandBhu] = useState(false);

  const aiuText = officialContent.about.aiu;
  const bhuText = officialContent.about.bhu;
  const committees = officialContent.festCommittees || [];

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: s.nav_home, href: '/' },
          { label: s.nav_help, href: '/help' },
          { label: s.about_festival_title },
        ]}
      />
      <PageTopBar title={s.about_festival_title} />

      <section className="bg-bhu-sand/60 border border-bhu-sand-border rounded p-5 flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold text-bhu-maroon m-0">
          {officialContent.festival.brandName} ({officialContent.festival.brandNameHindi})
        </h2>
        <p className="m-0 text-sm sm:text-base text-bhu-ink font-semibold">
          {officialContent.festival.fullName}
        </p>
        <p className="m-0 text-sm text-bhu-ink-muted tabular-nums">
          {officialContent.festival.dates.display} · {officialContent.festival.host}
        </p>
      </section>

      {/* AIU */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Association of Indian Universities (AIU)" />
        <p className={`m-0 text-sm sm:text-base text-bhu-ink leading-relaxed whitespace-pre-line ${expandAiu ? '' : 'line-clamp-6'}`}>
          {aiuText}
        </p>
        <button
          type="button"
          onClick={() => setExpandAiu((v) => !v)}
          className="self-start min-h-[44px] text-sm font-bold text-bhu-maroon underline underline-offset-4 cursor-pointer"
        >
          {expandAiu ? s.show_less : s.read_more}
        </button>
      </section>

      {/* BHU */}
      <section className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 flex flex-col gap-3">
        <SectionHeader title="Banaras Hindu University (BHU)" />
        <p className={`m-0 text-sm sm:text-base text-bhu-ink leading-relaxed whitespace-pre-line ${expandBhu ? '' : 'line-clamp-6'}`}>
          {bhuText}
        </p>
        <button
          type="button"
          onClick={() => setExpandBhu((v) => !v)}
          className="self-start min-h-[44px] text-sm font-bold text-bhu-maroon underline underline-offset-4 cursor-pointer"
        >
          {expandBhu ? s.show_less : s.read_more}
        </button>
      </section>

      {/* Festival Committees Accordion */}
      {committees.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionHeader title="Festival Committees" trailing={String(committees.length)} />
          <div className="bg-bhu-ivory border border-bhu-sand-border rounded divide-y divide-bhu-sand-border/80">
            {committees.map((cm, idx) => (
              <details key={`${cm.name}-${idx}`} className="group px-4 sm:px-5 py-1">
                <summary className="list-none flex items-center justify-between gap-3 py-3 cursor-pointer min-h-[48px] font-bold text-sm sm:text-base text-bhu-ink">
                  <span>{cm.name}</span>
                  <ChevronDown className="w-4 h-4 text-bhu-maroon shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <div className="pb-4 flex flex-col gap-1.5 text-sm text-bhu-ink-muted">
                  {cm.chairperson && (
                    <p className="m-0">
                      <strong className="text-bhu-maroon">Chairperson: </strong>
                      <span className="text-bhu-ink">{cm.chairperson}</span>
                    </p>
                  )}
                  {cm.coChairperson && (
                    <p className="m-0">
                      <strong className="text-bhu-maroon">Co-Chairperson: </strong>
                      <span className="text-bhu-ink">{cm.coChairperson}</span>
                    </p>
                  )}
                  {cm.members.length > 0 && (
                    <p className="m-0 leading-relaxed">
                      <strong className="text-bhu-maroon">Members: </strong>
                      {cm.members.join(', ')}
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function PrivacyPage() {
  const { prefs, s } = useApp();
  const isHi = prefs.lang === 'hi';

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <Breadcrumb
        items={[{ label: s.nav_home, href: '/' }, { label: s.privacy_policy_title }]}
      />
      <PageTopBar title={s.privacy_policy_title} />

      <div className="bg-bhu-ivory border border-bhu-sand-border rounded p-5 sm:p-6 flex flex-col gap-4 text-sm sm:text-base text-bhu-ink leading-relaxed">
        {isHi ? (
          <>
            <p className="m-0">
              काशी युवा महोत्सव 2027 मार्गदर्शिका में प्रतिभागियों और आगंतुकों के लिए कोई खाता या लॉगिन आवश्यक नहीं है। आपकी सहेजी गई प्रतियोगिताएँ, पढ़ी गई सूचनाएँ, भाषा पसंद और चयनित दल केवल आपके अपने डिवाइस (localStorage) में सहेजे जाते हैं।
            </p>
            <p className="m-0">
              खोया-पाया फ़ॉर्म के माध्यम से जमा किए गए नाम और फ़ोन नंबर कभी भी सार्वजनिक नहीं दिखाए जाते; वे केवल अधिकृत महोत्सव स्टाफ़ के लिए सुरक्षित रूप से उपलब्ध होते हैं ताकि वे सामान लौटाने में सहायता कर सकें।
            </p>
            <p className="m-0">
              स्थान और दिशा-निर्देश लिंक Google Maps खोलते हैं जो अपनी स्वयं की गोपनीयता नीति के अंतर्गत काम करते हैं।
            </p>
          </>
        ) : (
          <>
            <p className="m-0">
              The Kashi Yuva Mahotsav 2027 guide does not require accounts or sign-ins for participants or visitors. Your saved schedule, read notices, language preference, and selected contingent are stored locally on your device only.
            </p>
            <p className="m-0">
              Reporter names and phone numbers submitted through the Lost & Found desk are never displayed publicly. Open lost-item summaries appear without contact details, while found items and reporter contacts remain visible only to authorised festival staff.
            </p>
            <p className="m-0">
              Venue maps and directions links use Google Maps, which operates under its own privacy terms.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
