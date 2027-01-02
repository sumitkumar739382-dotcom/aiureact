import { useApp } from '../context/AppContext';
import { PageBanner } from '../components/ui';

const DEVELOPERS = [
  { id: 'ambuj-singh', name: 'Ambuj Singh', github: 'https://github.com/aj-6396' },
  { id: 'sumit-kumar', name: 'Sumit Kumar', github: 'https://github.com/sumitkumar739382-dotcom' },
  { id: 'satvik-patwardhan', name: 'Satvik Patwardhan', github: 'https://github.com/eyekay-gh' },
  { id: 'raj-srivastava', name: 'Raj Srivastava', github: 'https://github.com/rajsriv' },
] as const;

export function DevelopersPage() {
  const { s, navigate } = useApp();

  return (
    <div className="stack-md">
      <PageBanner
        title="Developer Team"
        subtitle={s.date_pill}
        image="/images/img_bhu_hero_banner.webp"
        tone="violet"
        showBack
        backFallback="/committee"
      />

      <article className="fest-card fest-card-pad-lg stack-md">
        <section className="stack-xs">
          <h2 className="section-title">Kashi Yuva Mahotsav 2027 — Official Website Developers</h2>
          <p className="m-0 leading-relaxed">
            This official web portal for <strong>Kashi Yuva Mahotsav 2027</strong> (AIU 40th
            Inter-University North Central Zone Youth Festival, 6–10 January 2027, hosted by the
            Office of the Dean of Students, Banaras Hindu University, Varanasi) was designed and
            developed by:
          </p>
        </section>

        <section aria-labelledby="dev-list-heading" className="stack-sm">
          <h2 id="dev-list-heading" className="section-title">
            Team Members
          </h2>
          <ul className="committee-people-grid">
            {DEVELOPERS.map((dev) => (
              <li key={dev.id} id={dev.id} className="committee-person-item">
                <strong className="committee-person-name">
                  <a
                    href={dev.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dev-name-link"
                  >
                    {dev.name}
                  </a>
                </strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="stack-xs">
          <h2 className="section-title">Festival Links</h2>
          <p className="m-0 leading-relaxed">
            <a
              href="/"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
            >
              Home
            </a>{' '}
            ·{' '}
            <a
              href="/events"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                navigate('/events');
              }}
            >
              Events
            </a>{' '}
            ·{' '}
            <a
              href="/committee"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                navigate('/committee');
              }}
            >
              Organising Committee
            </a>{' '}
            ·{' '}
            <a
              href="/about"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                navigate('/about');
              }}
            >
              About AIU &amp; BHU
            </a>{' '}
            ·{' '}
            <a
              href="/privacy"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                navigate('/privacy');
              }}
            >
              Privacy Policy
            </a>
          </p>
        </section>
      </article>
    </div>
  );
}
