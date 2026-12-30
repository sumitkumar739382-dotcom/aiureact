import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCategory, formatDay, formatDuration, formatVenueCount, getStrings } from '../src/i18n/strings.ts';

describe('English-only strings and legacy language fallback', () => {
  it('returns identical English non-empty strings even if hi is passed', () => {
    const en = getStrings('en');
    const hi = getStrings('hi');
    assert.deepEqual(hi, en);

    for (const key of Object.keys(en)) {
      assert.equal(typeof en[key], 'string', `EN key ${key} must be a string`);
      assert.ok(en[key].trim().length > 0, `EN key ${key} must not be empty`);
      assert.doesNotMatch(en[key], /[\u0900-\u097F]/, `EN key ${key} must not contain Devanagari`);
    }
  });

  it('uses To be announced wording for missing values in English and hi fallback', () => {
    assert.equal(getStrings('en').to_be_announced, 'To be announced');
    assert.equal(getStrings('hi').to_be_announced, 'To be announced');
  });

  it('formats days, durations, venue counts, and categories in English even when hi is passed', () => {
    assert.equal(formatDay('en', 1), 'Day 1');
    assert.equal(formatDay('hi', 1), 'Day 1');
    assert.equal(formatDuration('en', 10), '10 mins');
    assert.equal(formatDuration('hi', 10), '10 mins');
    assert.equal(formatVenueCount('en', 1), '1 venue');
    assert.equal(formatVenueCount('en', 5), '5 venues');
    assert.equal(formatVenueCount('hi', 5), '5 venues');
    assert.equal(formatVenueCount('en', -1), '');
    assert.equal(formatVenueCount('en', NaN), '');
    assert.equal(formatCategory('en', 'Music'), 'Music');
    assert.equal(formatCategory('hi', 'Music'), 'Music');
  });

  it('hides the English/Hindi switch in SettingsPage and forces English in AppContext', async () => {
    const fs = await import('node:fs');
    const settings = fs.readFileSync('src/pages/SettingsPage.tsx', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');

    assert.doesNotMatch(settings, /setLanguage\('hi'\)/);
    assert.doesNotMatch(settings, /language_setting/);
    assert.doesNotMatch(settings, /हिन्दी|हिंदी/);
    assert.doesNotMatch(ctx, /parsed\.lang === 'hi' \? 'hi' : 'en'/);
    assert.match(ctx, /persistPrefs\(\{ \.\.\.prefs, lang: 'en' \}\)/);
  });
});
