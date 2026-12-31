import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { categorySlug, isCompetitionEvent, sortEvents } from '../src/utils/helpers.ts';

describe('event merge, category helpers, and sort', () => {
  it('sorts events by day (with day 0/TBA last), then parsed start time, then title', () => {
    const input = [
      { id: 'tba', title: 'Zeta Event', day: 0, startTime: '' },
      { id: 'd2-pm', title: 'Afternoon Event', day: 2, startTime: '02:00 PM' },
      { id: 'd1-late-b', title: 'Beta Event', day: 1, startTime: '11:00 AM' },
      { id: 'd1-late-a', title: 'Alpha Event', day: 1, startTime: '11:00 AM' },
      { id: 'd1-early', title: 'Early Event', day: 1, startTime: '09:30 AM' },
      { id: 'd2-am', title: 'Morning Event', day: 2, startTime: '09:00 AM' },
    ];

    const sortedIds = sortEvents(input).map((e) => e.id);
    assert.deepEqual(sortedIds, [
      'd1-early',
      'd1-late-a',
      'd1-late-b',
      'd2-am',
      'd2-pm',
      'tba',
    ]);
  });

  it('classifies competition vs miscellaneous events and builds clean category slugs', () => {
    assert.equal(isCompetitionEvent({ category: 'Music' }), true);
    assert.equal(isCompetitionEvent({ category: 'Miscellaneous' }), false);
    assert.equal(categorySlug('Fine Arts'), 'fine-arts');
    assert.equal(categorySlug(' Music & Vocal '), 'music-vocal');
  });

  it('maps day, startTime, and venueId safely from event slots in src/services/api.ts mapEventRow', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const fnStart = api.indexOf('export function mapEventRow');
    assert.ok(fnStart >= 0, 'mapEventRow must exist in src/services/api.ts');
    const snippet = api.slice(fnStart, fnStart + 1200);
    assert.match(snippet, /slot\?\.day/);
    assert.match(snippet, /slot\?\.start_time/);
    assert.match(snippet, /slot\?\.venue_id/);
  });

  it('applies category banner colour classes via PageBanner categoryTone without inline styles', () => {
    const eventsPage = fs.readFileSync('src/pages/EventsPage.tsx', 'utf8');
    const ui = fs.readFileSync('src/components/ui.tsx', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');
    assert.match(eventsPage, /categoryTone=/);
    assert.match(ui, /page-banner-cat-\$\{slug\}/);
    assert.match(css, /\.page-banner-cat-music/);
    assert.match(css, /\.page-banner-cat-dance/);
    assert.match(css, /\.page-banner-cat-theatre/);
    assert.match(css, /\.page-banner-cat-literary/);
    assert.match(css, /\.page-banner-cat-fine-arts/);
    assert.match(css, /\.page-banner-cat-miscellaneous/);
  });

  it('keeps official_fest_data.json and migration 0017 synced with the updated tentative schedule', () => {
    const data = JSON.parse(fs.readFileSync('src/data/official_fest_data.json', 'utf8'));
    const byId = new Map(data.events.map((e) => [e.id, e]));

    const expected = [
      ['cultural-procession', 1, '12:00 PM', 'swatantrata_bhawan'],
      ['music-classical-non-percussion', 2, '02:30 PM', 'k_n_udupa_auditorium'],
      ['music-light-vocal', 3, '09:30 AM', 'pt_onkar_nath_thakur_prekshagrih'],
      ['music-western-instrumental', 3, '09:30 AM', 'k_n_udupa_auditorium'],
      ['dance-folk-tribal', 3, '02:30 PM', 'pt_onkar_nath_thakur_prekshagrih'],
      ['theatre-skit', 3, '02:30 PM', 'swatantrata_bhawan'],
      ['theatre-mimicry', 3, '05:00 PM', 'swatantrata_bhawan'],
      ['theatre-mime', 4, '09:30 AM', 'swatantrata_bhawan'],
      ['dance-classical', 4, '11:30 AM', 'swatantrata_bhawan'],
      ['fa-rangoli', 4, '02:30 PM', 'swatantrata_bhawan'],
      ['lit-general-quiz', 4, '02:30 PM', 'faculty_lounge_faculty_of_law'],
      ['dance-creative-choreography', 4, '04:30 PM', 'pt_onkar_nath_thakur_prekshagrih'],
      ['valedictory-ceremony', 5, '10:00 AM', 'swatantrata_bhawan'],
    ];

    for (const [id, day, startTime, venueId] of expected) {
      const ev = byId.get(id);
      assert.ok(ev, `Missing event ${id}`);
      assert.equal(ev.day, day, `${id} day`);
      assert.equal(ev.startTime, startTime, `${id} startTime`);
      assert.equal(ev.venueId, venueId, `${id} venueId`);
    }

    assert.match(byId.get('cultural-procession').description, /Agriculture Sports Ground/);
    const processionNotice = data.notices.find((n) => n.id === 'sched-cultural-procession');
    assert.match(processionNotice.title, /12:00 PM/);
    assert.match(processionNotice.body, /Agriculture Sports Ground/);

    const mig = fs.readFileSync('supabase/migrations/0017_update_schedule.sql', 'utf8');
    assert.match(mig, /'cultural-procession',\s*1,\s*'12:00'::time/);
    assert.match(mig, /'valedictory-ceremony',\s*5,\s*'10:00'::time,\s*'k_n_udupa_auditorium'/);
    assert.match(mig, /'fa-rangoli',\s*4,\s*'14:30'::time,\s*'swatantrata_bhawan'/);
    assert.match(mig, /theatre-one-act-play.*and day = 2/s);
    assert.match(mig, /theatre-one-act-play.*and day = 3/s);

    const valedictoryNotice = data.notices.find((n) => n.id === 'sched-valedictory');
    assert.match(valedictoryNotice.body, /Swatantrata Bhawan/);
    assert.match(byId.get('valedictory-ceremony').description, /Swatantrata Bhawan/);
    assert.match(byId.get('valedictory-ceremony').rules, /Swatantrata Bhawan/);

    const mig21 = fs.readFileSync('supabase/migrations/0021_move_valedictory_to_swatantrata_bhawan.sql', 'utf8');
    assert.match(mig21, /venue_id\s*=\s*'swatantrata_bhawan'/);
    assert.match(mig21, /Valedictory Ceremony at Swatantrata Bhawan/);

    const oneAct = byId.get('theatre-one-act-play');
    assert.equal(oneAct.day, 2);
    assert.ok(Array.isArray(oneAct.additionalSlots));
    assert.ok(oneAct.additionalSlots.some((s) => s.day === 3 && s.startTime === '09:30 AM'));

    const eventsPage = fs.readFileSync('src/pages/EventsPage.tsx', 'utf8');
    assert.match(eventsPage, /additionalSlots/);
    assert.match(eventsPage, /slotKey/);

    const infoPages = fs.readFileSync('src/pages/InfoPages.tsx', 'utf8');
    assert.match(infoPages, /about-card-split/);
    assert.match(infoPages, /href="https:\/\/aiu\.ac\.in"[\s\S]*?\/images\/about\/aiu\.webp/);
    assert.match(infoPages, /committee-accordion-list/);
    assert.match(infoPages, /committee-card-accordion/);
  });
});
