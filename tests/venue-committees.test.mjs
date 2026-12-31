import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getVenuePhotoUrl } from '../src/data/staticContent.ts';
import { formatVenueCount } from '../src/i18n/strings.ts';
import { venueDirectionsHref } from '../src/utils/helpers.ts';

describe('Seminar Hall, Institute of Science venue and Venue Committees', () => {
  it('adds Seminar Hall, Institute of Science while keeping all existing venues and moving no events', () => {
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    const ids = data.venues.map((v) => v.id);
    assert.equal(ids.length, 6);
    assert.ok(ids.includes('faculty_lounge_faculty_of_law'));
    assert.ok(ids.includes('seminar_hall_institute_of_science'));

    const seminar = data.venues.find((v) => v.id === 'seminar_hall_institute_of_science');
    assert.equal(seminar.name, 'Seminar Hall, Institute of Science');
    assert.equal(seminar.lat, null);
    assert.equal(seminar.lng, null);
    assert.equal(seminar.mapsUrl, 'https://share.google/Vw2peVI6v6H76kAeD');
    assert.equal(venueDirectionsHref(seminar), 'https://share.google/Vw2peVI6v6H76kAeD');
    assert.equal(getVenuePhotoUrl(seminar.id), '/assets/aistudio/image_5ca17427.png');
    assert.ok(fs.existsSync('public/assets/aistudio/image_5ca17427.png'));

    const movedEvents = data.events.filter((e) => e.venueId === 'seminar_hall_institute_of_science');
    assert.equal(movedEvents.length, 0);

    assert.equal(formatVenueCount('en', data.venues.length), '6 venues');
  });

  it('keeps SQL migration 0024, seed.sql, setup_all.sql, and sitemap.xml in sync', () => {
    const mig = fs.readFileSync('supabase/migrations/0024_add_seminar_hall_venue.sql', 'utf8');
    const seed = fs.readFileSync('supabase/seed.sql', 'utf8');
    const setupAll = fs.readFileSync('supabase/setup_all.sql', 'utf8');
    const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');

    for (const sql of [mig, seed, setupAll]) {
      assert.match(sql, /'seminar_hall_institute_of_science'/);
      assert.match(sql, /'Seminar Hall, Institute of Science'/);
      assert.match(sql, /'https:\/\/share\.google\/Vw2peVI6v6H76kAeD'/);
      assert.match(sql, /on conflict \(id\) do update/i);
    }
    assert.match(sitemap, /\/venues\/seminar_hall_institute_of_science<\/loc>/);
  });

  it('stores all 5 Venue Committees offline with Chairperson first, dept/role, and no emails or phone numbers', () => {
    const content = JSON.parse(fs.readFileSync('src/data/aiu_unifest_content.json', 'utf8'));
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    const venueIds = new Set(data.venues.map((v) => v.id));

    const committees = content.venueCommittees;
    assert.equal(committees.length, 5);
    assert.deepEqual(
      committees.map((c) => [c.venueId, c.members.length]),
      [
        ['swatantrata_bhawan', 10],
        ['pt_onkar_nath_thakur_prekshagrih', 6],
        ['faculty_of_visual_arts', 6],
        ['seminar_hall_institute_of_science', 7],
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
});
