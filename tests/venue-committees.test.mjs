import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getVenuePhotoUrl } from '../src/data/staticContent.ts';
import { formatVenueCount } from '../src/i18n/strings.ts';

describe('Festival venues and Venue Committees', () => {
  it('keeps all 5 venues including Senate Hall, Swatantrata Bhawan and LT-1, Faculty of Visual Arts', () => {
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    const ids = data.venues.map((v) => v.id);
    assert.equal(ids.length, 5);
    assert.ok(ids.includes('senate_hall_swatantrata_bhawan'));

    const visualArts = data.venues.find((v) => v.id === 'faculty_of_visual_arts');
    assert.equal(visualArts.name, 'LT-1, Faculty of Visual Arts');

    const omkar = data.venues.find((v) => v.id === 'pt_onkar_nath_thakur_prekshagrih');
    assert.equal(omkar.name, 'Pt. Omkar Nath Thakur Auditorium');

    const udupa = data.venues.find((v) => v.id === 'k_n_udupa_auditorium');
    assert.equal(udupa.name, 'K.N. Udupa Auditorium');

    const senate = data.venues.find((v) => v.id === 'senate_hall_swatantrata_bhawan');
    assert.equal(senate.name, 'Senate Hall, Swatantrata Bhawan');
    assert.equal(senate.mapsUrl, 'https://maps.app.goo.gl/JBTq7K3Bby4drHuF7');
    assert.equal(getVenuePhotoUrl(senate.id), '/images/venues/venue_swatantrata_bhawan.jpg');

    assert.equal(formatVenueCount('en', data.venues.length), '5 venues');
  });

  it('keeps SQL migrations 0025, 0026, seed.sql, setup_all.sql, and sitemap.xml in sync', () => {
    const mig25 = fs.readFileSync('supabase/migrations/0025_official_programme_update.sql', 'utf8');
    const mig26 = fs.readFileSync('supabase/migrations/0026_schedule_update_from_official_md.sql', 'utf8');
    const seed = fs.readFileSync('supabase/seed.sql', 'utf8');
    const setupAll = fs.readFileSync('supabase/setup_all.sql', 'utf8');
    const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');

    for (const sql of [mig25, seed, setupAll]) {
      assert.match(sql, /'senate_hall_swatantrata_bhawan'/);
      assert.match(sql, /'Senate Hall, Swatantrata Bhawan'/);
      assert.match(sql, /'LT-1, Faculty of Visual Arts'/);
    }
    for (const sql of [mig26, seed, setupAll]) {
      assert.match(sql, /'Pt\. Omkar Nath Thakur Auditorium'/);
      assert.match(sql, /'K\.N\. Udupa Auditorium'/);
    }
    assert.doesNotMatch(sitemap, /\/venues\/seminar_hall_institute_of_science<\/loc>/);
    assert.doesNotMatch(sitemap, /\/venues\/faculty_lounge_faculty_of_law<\/loc>/);
    assert.match(sitemap, /\/venues\/senate_hall_swatantrata_bhawan<\/loc>/);
  });

  it('stores all 4 Venue Committees offline with Chairperson first, dept/role, and no emails or phone numbers', () => {
    const content = JSON.parse(fs.readFileSync('src/data/aiu_unifest_content.json', 'utf8'));
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    const venueIds = new Set(data.venues.map((v) => v.id));

    const committees = content.venueCommittees;
    assert.equal(committees.length, 4);
    assert.deepEqual(
      committees.map((c) => [c.venueId, c.members.length]),
      [
        ['swatantrata_bhawan', 10],
        ['pt_onkar_nath_thakur_prekshagrih', 6],
        ['faculty_of_visual_arts', 6],
        ['k_n_udupa_auditorium', 6],
      ],
    );

    const serialized = JSON.stringify(committees);
    assert.doesNotMatch(serialized, /[\u0900-\u097F]/, 'Venue Committees must be English only');
    assert.doesNotMatch(serialized, /@/, 'Venue Committees must not include emails');
    assert.doesNotMatch(serialized, /\+?\d[\d\s-]{6,}\d/, 'Venue Committees must not include phone numbers');

    for (const vc of committees) {
      assert.ok(venueIds.has(vc.venueId), `Unknown venueId: ${vc.venueId}`);
      assert.equal(vc.chairperson.role, 'Chairperson');
      assert.ok(vc.chairperson.name.trim().length > 0);
      assert.ok(vc.chairperson.department.trim().length > 0);
      for (const m of vc.members) {
        assert.ok(m.name.trim().length > 0);
        assert.ok(m.department.trim().length > 0);
        assert.ok(m.role.trim().length > 0);
      }
    }

    const swatantrata = committees.find((c) => c.venueId === 'swatantrata_bhawan');
    const somu = swatantrata.members.find((m) => m.name === 'Dr. Somu Singh');
    assert.equal(somu.department, 'Education');
    assert.equal(somu.role, 'Student Advisor');
  });

  it('renders Venue Committees grouped by venue with venue page links and search support on CommitteePage', () => {
    const src = fs.readFileSync('src/pages/InfoPages.tsx', 'utf8');
    assert.match(src, /Venue Committees/);
    assert.match(src, /officialContent\.venueCommittees/);
    assert.match(src, /\/venues\/\$\{encodeURIComponent\(vc\.venueId\)\}/);
    assert.match(src, /venueCommittees\.length === 0/);
    const chairIdx = src.indexOf('venue-committee-chair');
    const membersIdx = src.indexOf('vc.members.map');
    assert.ok(chairIdx > 0 && membersIdx > chairIdx, 'Chairperson must render before members');
  });

  it('filters remote and cached venues to the active official venues list', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    assert.match(api, /\.filter\(\(v\)\s*=>\s*bundledVenueCoords\.has\(v\.id\)\)/);
    assert.match(ctx, /const activeVenues = bundle\.venues\.filter\(\(v\)\s*=>\s*officialVenueIds\.has\(v\.id\)\)/);
  });
});
