import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BHU_CAMPUS_EMBED_URL,
  BHU_CAMPUS_MAPS_URL,
  getActiveNavId,
  hasValidCoordinates,
  matchesRoutePrefix,
  venueDirectionsHref,
  venueEmbedSrc,
} from '../src/utils/helpers.ts';
import { formatVenueCount } from '../src/i18n/strings.ts';

describe('navigation active-state matching', () => {
  it('matches exact routes and nested paths without prefix collisions', () => {
    assert.equal(matchesRoutePrefix('/', '/'), true);
    assert.equal(matchesRoutePrefix('/events', '/'), false);
    assert.equal(matchesRoutePrefix('/events', '/events'), true);
    assert.equal(matchesRoutePrefix('/events/classical-vocal', '/events'), true);
    assert.equal(matchesRoutePrefix('/events-extra', '/events'), false);
    assert.equal(matchesRoutePrefix('/venues/', '/venues'), true);
  });

  it('highlights only the matching nav item and never highlights Help on unrelated routes', () => {
    assert.equal(getActiveNavId('/'), 'home');
    assert.equal(getActiveNavId('/events'), 'events');
    assert.equal(getActiveNavId('/events/cultural-procession'), 'events');
    assert.equal(getActiveNavId('/venues'), 'venues');
    assert.equal(getActiveNavId('/venues/swatantrata_bhawan'), 'venues');
    assert.equal(getActiveNavId('/notices'), 'notices');
    assert.equal(getActiveNavId('/notices/123'), 'notices');
    assert.equal(getActiveNavId('/gallery'), 'gallery');
    assert.equal(getActiveNavId('/lost-found'), 'lost-found');
    assert.equal(getActiveNavId('/accommodation'), 'accommodation');
    assert.equal(getActiveNavId('/settings'), 'settings');
    assert.equal(getActiveNavId('/help'), 'help');
    assert.equal(getActiveNavId('/admin'), null);
    assert.equal(getActiveNavId('/staff-login'), null);
    assert.equal(getActiveNavId('/committee'), null);
    assert.equal(getActiveNavId('/rules-info'), null);
    assert.equal(getActiveNavId('/about'), null);
    assert.equal(getActiveNavId('/messages'), null);
  });
});

describe('venue coordinates and Google Maps integration', () => {
  it('validates real latitude/longitude values and rejects missing or out-of-range values', () => {
    assert.equal(hasValidCoordinates(25.2607344, 82.994527), true);
    assert.equal(hasValidCoordinates(null, 82.99), false);
    assert.equal(hasValidCoordinates(undefined, undefined), false);
    assert.equal(hasValidCoordinates(NaN, 82.99), false);
    assert.equal(hasValidCoordinates(95, 82.99), false);
    assert.equal(hasValidCoordinates(25.26, 190), false);
    assert.equal(hasValidCoordinates('25.26', '82.99'), false);
  });

  it('defaults VenuesPage to BHU Campus (__campus__) instead of the first venue', () => {
    const src = fs.readFileSync('src/pages/VenuesPage.tsx', 'utf8');
    assert.match(src, /useState<string>\('__campus__'\)/);
    assert.match(src, /selectedId === '__campus__'\s*\?\s*null/);
  });

  it('builds Google Maps embed and directions URLs for BHU campus and all 6 official venues', () => {
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    assert.equal(data.venues.length, 6);

    assert.equal(venueEmbedSrc(null), BHU_CAMPUS_EMBED_URL);
    assert.equal(venueDirectionsHref(null), BHU_CAMPUS_MAPS_URL);
    assert.match(BHU_CAMPUS_EMBED_URL, /^https:\/\/maps\.google\.com\/maps\?/);
    assert.match(BHU_CAMPUS_EMBED_URL, /output=embed/);

    const uniquePairs = new Set();
    const unmappedIds = [];
    for (const v of data.venues) {
      if (v.id === 'seminar_hall_institute_of_science') {
        assert.equal(hasValidCoordinates(v.lat, v.lng), false);
        assert.equal(v.mapsUrl, 'https://share.google/Vw2peVI6v6H76kAeD');
        assert.equal(venueDirectionsHref(v), 'https://share.google/Vw2peVI6v6H76kAeD');
        assert.match(venueEmbedSrc(v), /Seminar%20Hall/);
        unmappedIds.push(v.id);
        continue;
      }

      assert.equal(hasValidCoordinates(v.lat, v.lng), true, `Missing coords for ${v.id}`);
      uniquePairs.add(`${v.lat},${v.lng}`);

      const embed = venueEmbedSrc(v);
      assert.equal(embed, `https://maps.google.com/maps?q=${v.lat},${v.lng}&z=17&output=embed&iwloc=`);

      const dir = venueDirectionsHref(v);
      assert.equal(dir, v.mapsUrl);
    }
    assert.equal(uniquePairs.size, 5);
    assert.deepEqual(unmappedIds, ['seminar_hall_institute_of_science']);

    assert.equal(
      venueDirectionsHref({ lat: 25.26, lng: 82.99 }),
      'https://www.google.com/maps/dir/?api=1&destination=25.26,82.99',
    );
    assert.equal(venueDirectionsHref({ lat: null, lng: null }), '');

    const unmappedEmbed = venueEmbedSrc({ name: 'Unmapped Hall', lat: null, lng: null });
    assert.match(unmappedEmbed, /Unmapped%20Hall/);
    assert.doesNotMatch(unmappedEmbed, /25\.2677/);
  });

  it('never invents fallback coordinates in src/services/api.ts mapVenueRow', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const fnStart = api.indexOf('export function mapVenueRow');
    assert.ok(fnStart >= 0, 'mapVenueRow must exist');
    const snippet = api.slice(fnStart, fnStart + 900);
    assert.match(snippet, /:\s*null/);
    assert.doesNotMatch(snippet, /25\.2677/);
  });

  it('contains no custom SVG map code and labels venue counts clearly in English', () => {
    const src = fs.readFileSync('src/pages/VenuesPage.tsx', 'utf8');
    assert.doesNotMatch(src, /createElementNS|SVG_NS|projectVenuesToMap|venue-pin-map|venue-map-compass|venue-map-scale/);
    assert.equal(formatVenueCount('en', 1), '1 venue');
    assert.equal(formatVenueCount('en', 5), '5 venues');
    assert.equal(formatVenueCount('hi', 5), '5 venues');
  });
});

describe('hidden admin and staff login entry points', () => {
  it('removes all visible /admin and /staff-login links from public UI files', () => {
    const publicFiles = [
      'src/components/Layout.tsx',
      'src/pages/HomePage.tsx',
      'src/pages/SettingsPage.tsx',
      'src/pages/HelpPage.tsx',
      'src/pages/LostFoundPage.tsx',
      'src/pages/EventsPage.tsx',
      'src/pages/VenuesPage.tsx',
      'src/pages/NoticesPage.tsx',
      'src/pages/GalleryPage.tsx',
      'src/pages/InfoPages.tsx',
    ];
    for (const file of publicFiles) {
      const content = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(
        content,
        /\/admin|\/staff-login|staff_login_link/,
        `${file} must not link to /admin or /staff-login`,
      );
    }
  });

  it('keeps /admin and /staff-login routed to AdminPage with a login screen when logged out', () => {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    assert.match(app, /seg0 === 'admin' \|\| seg0 === 'staff-login'/);
    assert.match(app, /<AdminPage \/>/);

    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    assert.match(admin, /if \(!staff \|\| !accessToken\)/);
    assert.match(admin, /Authorised Staff Sign-In/);
  });

  it('provides a hidden 5-tap handleStaffPortalTap gesture on footer and Settings banner', () => {
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    const settings = fs.readFileSync('src/pages/SettingsPage.tsx', 'utf8');
    assert.match(ctx, /staffTapCountRef\.current >= 5/);
    assert.match(ctx, /navigate\('\/staff-login'\)/);
    assert.match(layout, /footer-credit" onClick=\{handleStaffPortalTap\}/);
    assert.match(settings, /onClick=\{handleStaffPortalTap\}/);
  });

  it('shows Admin Panel Quick Access tile on HomePage only when staff is logged in', () => {
    const home = fs.readFileSync('src/pages/HomePage.tsx', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    assert.match(ctx, /openAdminPanel = useCallback/);
    assert.match(ctx, /navigate\('\/admin'\)/);
    assert.match(home, /staff && !staff\.disabled/);
    assert.match(home, /onClick=\{openAdminPanel\}/);
  });

  it('hides capacity on faculty_lounge_faculty_of_law and renders Program Schedule before collapsible How to Reach', () => {
    const venues = fs.readFileSync('src/pages/VenuesPage.tsx', 'utf8');
    assert.match(venues, /faculty_lounge_faculty_of_law/);
    const schedIdx = venues.indexOf('s.program_schedule_heading');
    const reachIdx = venues.indexOf('s.how_to_reach_heading');
    assert.ok(schedIdx > 0 && reachIdx > schedIdx);
    assert.match(venues, /<details className="accordion-item">\s*<summary className="accordion-summary">\s*<span>\{s\.how_to_reach_heading\}<\/span>/);
    assert.match(venues, /formatEventDate\(ev\.day/);
  });
});
