import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RoleGuard } from '../src/utils/helpers.ts';

describe('Daily Bites newsletter', () => {
  it('defines idempotent migration 0023_daily_bites.sql synced in setup_all.sql with organiser RLS', () => {
    const mig = fs.readFileSync('supabase/migrations/0023_daily_bites.sql', 'utf8');
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');

    for (const sql of [mig, setup]) {
      assert.match(sql, /create table if not exists public\.daily_bites/i);
      assert.match(sql, /day (?:int|integer) not null unique check \(day between 1 and 5\)/i);
      assert.match(sql, /"Public read daily_bites"/);
      assert.match(sql, /public\.is_staff_with\(array\['super_admin', 'organiser'\]\)/i);
    }
    assert.match(setup, /0023_daily_bites\.sql/);
  });

  it('grants Daily Bites management only to active super_admin and organiser roles', () => {
    assert.equal(RoleGuard.canManageDailyBites('super_admin', false), true);
    assert.equal(RoleGuard.canManageDailyBites('organiser', false), true);
    assert.equal(RoleGuard.canManageDailyBites('tech_volunteer', false), false);
    assert.equal(RoleGuard.canManageDailyBites('volunteer', false), false);
    assert.equal(RoleGuard.canManageDailyBites('organiser', true), false);
    assert.equal(RoleGuard.canManageDailyBites('super_admin', true), false);
  });

  it('renders DailyBitesSection below the banner, above FestivalSpiritCarousel, and replaced by the live stream when active', () => {
    const home = fs.readFileSync('src/pages/HomePage.tsx', 'utf8');
    const liveIdx = home.indexOf('className="home-live-banner"');
    const bitesIdx = home.indexOf('<DailyBitesSection />');
    const carouselIdx = home.indexOf('<FestivalSpiritCarousel />');

    assert.ok(liveIdx > 0, 'Live stream banner must exist on HomePage');
    assert.ok(bitesIdx > liveIdx, 'DailyBitesSection must be rendered as the fallback for the live stream banner');
    assert.match(home, /\)\s*:\s*\(\s*<DailyBitesSection \/>\s*\)\}/);
    assert.ok(carouselIdx > bitesIdx, 'DailyBitesSection must appear above FestivalSpiritCarousel');
    assert.equal(home.match(/<DailyBitesSection \/>/g)?.length, 1, 'DailyBitesSection must render only once');
  });

  it('wires DailyBitesSection, AdminPage daily_bites tab, API helpers, CSS, and SW caching', () => {
    const section = fs.readFileSync('src/components/DailyBitesSection.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');
    const sw = fs.readFileSync('public/sw.js', 'utf8');

    assert.match(section, /if \(bitesByDay\.size === 0\) \{\s*return null;\s*\}/);
    assert.match(section, /const SUMMARY_PREVIEW_WORDS = 6;/);
    assert.match(section, /summaryExpanded \? 'Show less' : 'Read more'/);
    assert.ok(
      section.indexOf('daily-bites-highlights') < section.indexOf('daily-bites-summary-wrap'),
      'Highlights must appear before the collapsed summary',
    );
    assert.match(section, /RoleGuard\.canManageDailyBites/);
    assert.match(section, /openAdminPanel\(\{ tab: 'daily_bites' \}\)/);
    assert.match(section, /role="tablist"/);
    assert.match(section, /role="tabpanel"/);
    assert.doesNotMatch(section, /[\u0900-\u097F]/, 'DailyBitesSection must be English-only');

    assert.match(admin, /daily_bites:\s*'Daily Bites'/);
    assert.match(admin, /activeTab === 'daily_bites' && canManageDailyBites/);
    assert.match(admin, /adminSaveDailyBite/);
    assert.match(admin, /adminDeleteDailyBite/);
    assert.doesNotMatch(admin, /window\.confirm/);

    assert.match(api, /export async function adminSaveDailyBite/);
    assert.match(api, /export async function adminDeleteDailyBite/);
    assert.match(api, /\/rest\/v1\/daily_bites\?select=\*&order=day\.asc/);

    assert.match(css, /\.daily-bites-card\s*\{/);
    assert.match(css, /\[data-theme="dark"\] \.daily-bites-card/);
    assert.doesNotMatch(
      css.slice(css.indexOf('/* Daily Bites'), css.indexOf('/* ===== Admin Live Vercel Web Analytics')),
      /backdrop-filter:|filter:\s*blur|@keyframes|animation:/,
    );

    assert.match(sw, /'\/rest\/v1\/daily_bites'/);
  });
});
