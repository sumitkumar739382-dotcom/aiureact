import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function collectFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (/\.(ts|tsx|js|mjs|json|html|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('TicketEventCard shared component', () => {
  it('is used in both EventsPage and SchedulePage with warm marigold surface', () => {
    const eventsPage = fs.readFileSync('src/pages/EventsPage.tsx', 'utf8');
    const schedulePage = fs.readFileSync('src/pages/SchedulePage.tsx', 'utf8');
    assert.match(eventsPage, /import \{ TicketEventCard \} from '\.\.\/components\/TicketEventCard';/);
    assert.match(eventsPage, /<TicketEventCard[\s\S]*?isLiveNow=\{isLiveNow\}/);
    assert.match(eventsPage, /className="ticket-list-surface"/);

    assert.match(schedulePage, /import \{ TicketEventCard \} from '\.\.\/components\/TicketEventCard';/);
    assert.match(schedulePage, /<TicketEventCard[\s\S]*?slotLabel=\{ev\.slotLabel\}/);
    assert.match(schedulePage, /className="ticket-list-surface"/);
  });

  it('uses lazy-loaded venue photo with local fallback and avoids fake dates for TBA events', () => {
    const card = fs.readFileSync('src/components/TicketEventCard.tsx', 'utf8');
    assert.match(card, /getVenuePhotoUrl\(event\.venueId\)/);
    assert.match(card, /FALLBACK_VENUE_PHOTO = '\/images\/img_bhu_hero_banner\.webp'/);
    assert.match(card, /loading="lazy"/);
    assert.match(card, /onError=/);
    assert.match(card, /event\.day >= 1 && event\.day <= 5/);
    assert.match(card, /event\.day \+ 5/);
    assert.match(card, /<span className="ticket-date-tba">TBA<\/span>/);
    assert.doesNotMatch(card, /hindiName/);
  });

  it('styles perforated tickets with CSS only (no blur, no looping animation, 80px mobile stub, dark gold dots)', () => {
    const css = fs.readFileSync('src/styles/style.css', 'utf8');
    const start = css.indexOf('/* Ticket-style event cards');
    assert.ok(start >= 0, 'Ticket card CSS section must exist');
    const section = css.slice(start, css.indexOf('/* Notices:', start));

    assert.match(section, /\.ticket-list-surface/);
    assert.match(section, /\.ticket-card/);
    assert.match(section, /flex:\s*0 0 80px;/);
    assert.match(section, /border-left:\s*2px dotted var\(--ticket-dot-color\);/);
    assert.match(section, /font-style:\s*italic;/);
    assert.match(section, /\[data-theme="dark"\] \.ticket-list-surface/);
    assert.match(section, /--ticket-card-bg:\s*#191C22;/);
    assert.doesNotMatch(section, /filter:\s*blur|backdrop-filter:|@keyframes|animation:/);
  });
});

describe('English-only website cleanup', () => {
  it('contains zero Devanagari characters across src/, public/*.html, and index.html', () => {
    const files = [
      ...collectFiles('src'),
      'index.html',
      'public/privacy.html',
      'public/offline.html',
      'public/404.html',
    ].filter((f) => fs.existsSync(f));

    const offenders = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (/[\u0900-\u097F]/.test(content)) offenders.push(file);
    }
    assert.deepEqual(offenders, []);
  });

  it('ignores hindi_name from Supabase event rows and keeps index.html English-only', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const mapStart = api.indexOf('export function mapEventRow(');
    assert.ok(mapStart >= 0, 'mapEventRow must exist');
    const mapBody = api.slice(mapStart, mapStart + 600);
    assert.match(mapBody, /hindiName:\s*null/);
    assert.doesNotMatch(mapBody, /row\.hindi_name/);

    const saveStart = api.indexOf('export async function adminSaveEvent(');
    assert.ok(saveStart >= 0, 'adminSaveEvent must exist');
    const saveBody = api.slice(saveStart, saveStart + 1800);
    assert.doesNotMatch(saveBody, /hindi_name/);

    const indexHtml = fs.readFileSync('index.html', 'utf8');
    assert.match(indexHtml, /"inLanguage": "en"/);
    assert.doesNotMatch(indexHtml, /og:locale:alternate/);
  });

  it('retains Devanagari font files and fonts.css while excluding them from SW precache', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    const precacheMatch = sw.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
    assert.ok(precacheMatch, 'PRECACHE_URLS must exist in public/sw.js');
    assert.doesNotMatch(precacheMatch[1], /noto-sans-devanagari-/);
    assert.ok(fs.existsSync('public/fonts/noto-sans-devanagari-devanagari-400.woff2'));
    assert.ok(fs.existsSync('public/css/fonts.css'));
    const fontsCss = fs.readFileSync('public/css/fonts.css', 'utf8');
    assert.match(fontsCss, /noto-sans-devanagari-devanagari-400\.woff2/);
  });
});
