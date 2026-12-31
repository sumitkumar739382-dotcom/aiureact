import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HOSTELS } from '../src/data/staticContent.ts';
import { getStrings } from '../src/i18n/strings.ts';

describe('Stay / Accommodation hostels list', () => {
  it('matches the 12 attached BHU hostels plus Nursing Hostel, BHU Trauma Centre', () => {
    const raw = JSON.parse(
      fs.readFileSync('public/assets/aistudio/BHU_Hostels_Names_and_Maps_e7f7f12e.json', 'utf8'),
    );
    assert.equal(HOSTELS.length, 13);
    assert.equal(HOSTELS.length, raw.length + 1);

    const ids = new Set();
    HOSTELS.slice(0, raw.length).forEach((h, i) => {
      assert.ok(!ids.has(h.id), `Duplicate hostel id: ${h.id}`);
      ids.add(h.id);
      assert.equal(h.name, raw[i].hostel_name);
      assert.equal(h.mapsUrl, raw[i].google_maps_link);
      if (h.imageUrl) {
        const diskPath = `public/${h.imageUrl.replace(/^\//, '')}`;
        assert.ok(fs.existsSync(diskPath), `Missing hostel image on disk: ${diskPath}`);
      }
    });

    const nursing = HOSTELS[12];
    assert.equal(nursing.id, 'nursing_bhu_trauma_centre');
    assert.equal(nursing.name, 'Nursing Hostel, BHU Trauma Centre');
    assert.equal(nursing.mapsUrl, 'https://maps.app.goo.gl/UoDEYr3Hw6QY5i2q7');
    assert.ok(!ids.has(nursing.id));
    const nursingDiskPath = `public/${nursing.imageUrl.replace(/^\//, '')}`;
    assert.ok(fs.existsSync(nursingDiskPath), `Missing hostel image on disk: ${nursingDiskPath}`);
  });

  it('references 13 BHU hostels in the Stay page intro copy', () => {
    const s = getStrings('en');
    assert.match(s.accommodation_intro, /13 BHU hostels/);
  });
});
