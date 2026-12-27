import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCategory, formatDay, formatDuration, formatVenueCount, getStrings } from '../src/i18n/strings.ts';

describe('i18n key parity and formatting', () => {
  it('has identical keys and non-empty strings in English and Hindi', () => {
    const en = getStrings('en');
    const hi = getStrings('hi');
    const enKeys = Object.keys(en).sort();
    const hiKeys = Object.keys(hi).sort();

    assert.deepEqual(hiKeys, enKeys);

    for (const key of enKeys) {
      assert.equal(typeof en[key], 'string', `EN key ${key} must be a string`);
      assert.equal(typeof hi[key], 'string', `HI key ${key} must be a string`);
      assert.ok(en[key].trim().length > 0, `EN key ${key} must not be empty`);
      assert.ok(hi[key].trim().length > 0, `HI key ${key} must not be empty`);
    }
  });

  it('uses To be announced wording for missing values in both languages', () => {
    assert.equal(getStrings('en').to_be_announced, 'To be announced');
    assert.equal(getStrings('hi').to_be_announced, 'घोषित किया जाना बाकी');
  });

  it('formats days, durations, venue counts, and categories in EN and HI', () => {
    assert.equal(formatDay('en', 1), 'Day 1');
    assert.equal(formatDay('hi', 1), 'दिन 1');
    assert.equal(formatDuration('en', 10), '10 mins');
    assert.equal(formatVenueCount('en', 1), '1 venue');
    assert.equal(formatVenueCount('en', 5), '5 venues');
    assert.equal(formatVenueCount('hi', 5), '5 स्थल');
    assert.equal(formatVenueCount('en', -1), '');
    assert.equal(formatVenueCount('en', NaN), '');
    assert.equal(formatCategory('en', 'Music'), 'Music');
    assert.ok(formatCategory('hi', 'Music').length > 0);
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
