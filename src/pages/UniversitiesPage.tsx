import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PARTICIPATING_UNIVERSITIES } from '../data/universities';
import { PageBanner } from '../components/ui';

const SORTED_UNIVERSITIES = [...PARTICIPATING_UNIVERSITIES]
  .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  .map((name, index) => ({
    name,
    number: index + 1,
  }));

export function UniversitiesPage() {
  const { s, prefs } = useApp();
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const totalCount = SORTED_UNIVERSITIES.length;

  const filtered = useMemo(() => {
    if (!normalizedQuery) return SORTED_UNIVERSITIES;
    return SORTED_UNIVERSITIES.filter((item) =>
      item.name.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const countLabel =
    prefs.lang === 'hi'
      ? `${totalCount} ${s.universities_count_suffix}`
      : `${totalCount} ${totalCount === 1 ? 'university' : s.universities_count_suffix}`;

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
          {filtered.map((item) => (
            <li key={item.name} className="university-item">
              <span className="university-number" aria-hidden="true">
                {item.number}
              </span>
              <span className="university-name">{item.name}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
