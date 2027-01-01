import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PARTICIPATING_UNIVERSITIES, UNIVERSITY_META } from '../src/data/universities.ts';
import { getStrings } from '../src/i18n/strings.ts';

const EXPECTED_UNIVERSITIES = [
  'Aligarh Muslim University',
  'Amity University Uttar Pradesh',
  'Apeejay Stya University, Gurugram',
  'Banaras Hindu University',
  'Bhagat Phool Singh Mahila Vishwavidyalaya, Sonipat',
  'Bhatkhande Music Institute, Lucknow',
  'Central University of Haryana',
  'Ch. Ranbir Singh University, Jind',
  'Chandigarh University, Unnao',
  'Chaudhary Devi Lal University, Sirsa',
  'Chhatrapati Shahu Ji Maharaj University, Kanpur',
  'Dayalbagh Educational Institute, Agra',
  'Deen Dayal Upadhyaya Gorakhpur University',
  'Deenbandhu Chhotu Ram University of Science and Technology, Murthal',
  'Dr. Bhimrao Ambedkar University, Agra',
  'Guru Jambheshwar University of Science and Technology, Hisar',
  'Indian Agricultural Research Institute',
  'Indira Gandhi University, Meerpur, Rewari',
  'Jamia Millia Islamia',
  'K.R. Mangalam University',
  'Kurukshetra University',
  'Maharishi Markandeshwar (Deemed to be University), Mullana, Ambala',
  'Manav Rachna International University (Deemed to be University), Faridabad',
  'NIILM University, Kaithal',
  'Om Sterling Global University, Hisar',
  'Sharda University',
  'Shree Guru Gobind Singh Tricentenary University',
  'Swami Vivekanand Subharti University',
  'University of Delhi',
  'Vidya University, Meerut',
];

describe('Participating Universities and Explore grid', () => {
  it('stores the exact 30 university names only, sorted alphabetically with no duplicates', () => {
    assert.equal(PARTICIPATING_UNIVERSITIES.length, 30);
    assert.deepEqual([...PARTICIPATING_UNIVERSITIES], EXPECTED_UNIVERSITIES);
    assert.equal(new Set(PARTICIPATING_UNIVERSITIES).size, PARTICIPATING_UNIVERSITIES.length);

    const sorted = [...PARTICIPATING_UNIVERSITIES].sort((a, b) =>
      a.localeCompare(b, 'en', { sensitivity: 'base' }),
    );
    assert.deepEqual([...PARTICIPATING_UNIVERSITIES], sorted);
    for (const entry of PARTICIPATING_UNIVERSITIES) {
      assert.equal(typeof entry, 'string');
    }
  });

  it('provides English labels for the tile and Participating Universities page and falls back for hi', () => {
    const en = getStrings('en');
    const hi = getStrings('hi');
    assert.equal(en.universities_title, 'Participating Universities');
    assert.equal(hi.universities_title, 'Participating Universities');
    assert.equal(en.universities_provisional, 'Provisional list');
    assert.equal(hi.universities_provisional, 'Provisional list');
    assert.equal(en.tile_universities, 'Universities');
    assert.equal(hi.tile_universities, 'Universities');
  });

  it('rearranges the Explore grid to 4x3 desktop with Events spanning 2 cols, Venues small, and Admin Panel separate', () => {
    const home = fs.readFileSync('src/pages/HomePage.tsx', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');

    const expectedOrder = [
      '/events',
      '/venues',
      '/accommodation',
      '/gallery',
      '/lost-found',
      '/committee',
      '/universities',
      '/rules-info',
      '/about',
      '/schedule',
      '/settings',
    ];
    const arrayMatch = home.match(/const exploreItems = \[([\s\S]*?)\];/);
    assert.ok(arrayMatch, 'Expected exploreItems array in HomePage.tsx');
    const paths = [...arrayMatch[1].matchAll(/path:\s*'([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(paths, expectedOrder);

    // Events is the only lead tile; Venues matches the other small tiles
    const leadFlags = [...arrayMatch[1].matchAll(/lead:\s*(true|false)/g)].map((m) => m[1]);
    assert.deepEqual(leadFlags, ['true', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'false', 'false']);

    // Admin Panel remains separate above the Explore grid
    assert.match(home, /quick-tile quick-tile-lead quick-tile-admin quick-tile-tone-maroon/);
    assert.doesNotMatch(home, /className="quick-lead-grid"/);

    // Unified grid: 2 columns on mobile, 4 columns >= 768px, Events full width on top
    assert.match(css, /\.quick-access-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /@media\s*\(min-width:\s*768px\)\s*\{\s*\.quick-access-grid\s*\{\s*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /\.quick-access-grid\s+\.quick-tile\.quick-tile-events\s*\{[\s\S]*?grid-column:\s*1 \/ -1;/);
  });

  it('lazy-loads UniversitiesPage and registers route, SEO title, sitemap, and offline styles', () => {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');
    const page = fs.readFileSync('src/pages/UniversitiesPage.tsx', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');

    assert.match(app, /const UniversitiesPage = lazy\(/);
    assert.match(app, /'universities',/);
    assert.match(app, /seg0 === 'universities'[\s\S]*?s\.universities_title/);
    assert.match(app, /if \(seg0 === 'universities'\) return <UniversitiesPage \/>;/);
    assert.match(sitemap, /https:\/\/youthfestbhu\.vercel\.app\/universities/);

    assert.match(page, /PARTICIPATING_UNIVERSITIES/);
    assert.match(page, /universities_provisional/);
    assert.match(page, /type="search"/);
    assert.match(page, /<ol className="universities-grid"/);

    assert.match(css, /\.universities-grid\s*\{[\s\S]*?grid-template-columns:\s*1fr;/);
    assert.match(css, /@media\s*\(min-width:\s*640px\)\s*\{\s*\.universities-grid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /@media\s*\(min-width:\s*1024px\)\s*\{\s*\.universities-grid\s*\{\s*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  });

  it('ships local official logos and HTTPS website links in UNIVERSITY_META', () => {
    const page = fs.readFileSync('src/pages/UniversitiesPage.tsx', 'utf8');
    assert.match(page, /UNIVERSITY_META/);
    assert.match(page, /safeHttpsUrl/);
    assert.match(page, /rel="noopener noreferrer"/);

    for (const name of PARTICIPATING_UNIVERSITIES) {
      const meta = UNIVERSITY_META[name];
      assert.ok(meta, `Missing UNIVERSITY_META entry for ${name}`);
      assert.ok(meta.logo?.startsWith('/images/universities/'), `Expected local logo for ${name}`);
      assert.ok(fs.existsSync(`public${meta.logo}`), `Missing logo file public${meta.logo}`);
      if (meta.website) {
        assert.match(meta.website, /^https:\/\//, `Expected HTTPS website for ${name}`);
      }
    }
  });
});
