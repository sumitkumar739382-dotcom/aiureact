import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HOSTELS } from '../src/data/staticContent.ts';
import { getStrings } from '../src/i18n/strings.ts';

describe('Stay / Accommodation hostels list', () => {
  it('matches the 12 attached BHU hostels names and Google Maps links in order', () => {
    const raw = JSON.parse(
      fs.readFileSync('public/assets/aistudio/BHU_Hostels_Names_and_Maps_e7f7f12e.json', 'utf8'),
    );
    assert.equal(HOSTELS.length, 12);
    assert.equal(HOSTELS.length, raw.length);

    const ids = new Set();
    HOSTELS.forEach((h, i) => {
      assert.ok(!ids.has(h.id), `Duplicate hostel id: ${h.id}`);
      ids.add(h.id);
      assert.equal(h.name, raw[i].hostel_name);
      assert.equal(h.mapsUrl, raw[i].google_maps_link);
      if (h.imageUrl) {
        const diskPath = `public/${h.imageUrl.replace(/^\//, '')}`;
        assert.ok(fs.existsSync(diskPath), `Missing hostel image on disk: ${diskPath}`);
      }
    });
  });

  it('references 12 BHU hostels in the Stay page intro copy', () => {
    const s = getStrings('en');
    assert.match(s.accommodation_intro, /12 BHU hostels/);
  });
});
