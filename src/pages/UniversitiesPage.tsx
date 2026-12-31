import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PARTICIPATING_UNIVERSITIES, UNIVERSITY_META } from '../data/universities';
import { safeHttpsUrl, safeMediaUrl } from '../utils/helpers';
import { PageBanner } from '../components/ui';

const SORTED_UNIVERSITIES = [...PARTICIPATING_UNIVERSITIES]
  .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  .map((name, index) => {
    const meta = UNIVERSITY_META[name] || {};
    return {
      name,
      number: index + 1,
      website: safeHttpsUrl(meta.website),
      logo: safeMediaUrl(meta.logo),
    };
  });

export function UniversitiesPage() {
  const { s } = useApp();
  const [query, setQuery] = useState('');
  const [failedLogos, setFailedLogos] = useState<Set<string>>(() => new Set());
  const normalizedQuery = query.trim().toLowerCase();
  const totalCount = SORTED_UNIVERSITIES.length;

  const filtered = useMemo(() => {
    if (!normalizedQuery) return SORTED_UNIVERSITIES;
    return SORTED_UNIVERSITIES.filter((item) =>
      item.name.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const countLabel = `${totalCount} ${totalCount === 1 ? 'university' : s.universities_count_suffix}`;

  return (
    <div className="stack-md">
      <PageBanner
        title={s.universities_title}
        subtitle={s.universities_banner_sub}
        kicker={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="plum"
      />

      <div className="universities-meta-bar">
        <div className="universities-meta-pills">
          <span className="pill pill-saffron-solid">{s.universities_provisional}</span>
          <span className="pill pill-primary">{countLabel}</span>
        </div>
        {normalizedQuery ? (
          <p className="universities-showing text-sm muted-text m-0" role="status" aria-live="polite">
            {`${s.universities_showing_prefix} ${filtered.length} ${s.universities_of} ${totalCount}`}
          </p>
        ) : null}
      </div>

      <div className="search-box">
        <label htmlFor="universities-search" className="sr-only">
          {s.search_universities_label}
        </label>
        <span className="search-box-icon" aria-hidden="true">
          <Search size={17} />
        </span>
        <input
          id="universities-search"
          type="search"
          className="input-field"
          placeholder={s.search_universities_placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </div>

      {filtered.length === 0 ? (
        <section className="fest-card fest-card-pad empty-state stack-sm">
          <p className="m-0 muted-text">{s.empty_results}</p>
          <div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setQuery('')}>
              {s.clear_search}
            </button>
          </div>
        </section>
      ) : (
        <ol className="universities-grid" aria-label={s.universities_title}>
          {filtered.map((item) => {
            const showLogo = Boolean(item.logo) && !failedLogos.has(item.name);
            return (
              <li key={item.name} className="university-item">
                {showLogo ? (
                  <span className="university-logo-wrap" aria-hidden="true">
                    <img
                      src={item.logo}
                      alt=""
                      className="university-logo-img"
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedLogos((prev) => {
                          if (prev.has(item.name)) return prev;
                          const next = new Set(prev);
                          next.add(item.name);
                          return next;
                        })
                      }
                    />
                  </span>
                ) : (
                  <span className="university-number" aria-hidden="true">
                    {item.number}
                  </span>
                )}
                <div className="university-body">
                  {item.website ? (
                    <a
                      href={item.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="university-name university-link"
                    >
                      <span>{item.name}</span>
                      <ExternalLink
                        size={13}
                        className="university-link-icon"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <span className="university-name">{item.name}</span>
                  )}
                  <span className="university-meta-num" aria-hidden="true">
                    {`#${item.number}`}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
