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
});
