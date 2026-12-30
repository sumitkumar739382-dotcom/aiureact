import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  extractYouTubeVideoId,
  youtubeLiveEmbedUrl,
  youtubeWatchUrl,
} from '../src/utils/helpers.ts';

const VALID_ID = 'dQw4w9WgXcQ';

test('extractYouTubeVideoId parses standard HTTPS YouTube URLs and raw IDs', () => {
  assert.equal(extractYouTubeVideoId(VALID_ID), VALID_ID);
  assert.equal(extractYouTubeVideoId(`  ${VALID_ID}  `), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://www.youtube.com/watch?v=${VALID_ID}`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://youtube.com/watch?t=12&v=${VALID_ID}&feature=share`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://m.youtube.com/live/${VALID_ID}?si=abc123`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://www.youtube.com/live/${VALID_ID}`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://youtu.be/${VALID_ID}?t=5`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://www.youtube.com/embed/${VALID_ID}`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://www.youtube-nocookie.com/embed/${VALID_ID}`), VALID_ID);
  assert.equal(extractYouTubeVideoId(`https://www.youtube.com/shorts/${VALID_ID}`), VALID_ID);
});

test('extractYouTubeVideoId rejects unsafe schemes, non-YouTube hosts, and malformed IDs', () => {
  assert.equal(extractYouTubeVideoId(''), '');
  assert.equal(extractYouTubeVideoId(null), '');
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), '');
  assert.equal(extractYouTubeVideoId(`http://www.youtube.com/watch?v=${VALID_ID}`), '');
  assert.equal(extractYouTubeVideoId(`https://evil.example/watch?v=${VALID_ID}`), '');
  assert.equal(extractYouTubeVideoId(`https://www.youtube.com.evil.example/watch?v=${VALID_ID}`), '');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=short'), '');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=toolong123456'), '');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/channel/UC1234567890'), '');
  assert.equal(extractYouTubeVideoId('not-a-valid-id'), '');
});

test('youtubeLiveEmbedUrl builds privacy-enhanced muted autoplay URL only for valid input', () => {
  assert.equal(
    youtubeLiveEmbedUrl(`https://www.youtube.com/live/${VALID_ID}`),
    `https://www.youtube-nocookie.com/embed/${VALID_ID}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`,
  );
  assert.equal(youtubeLiveEmbedUrl('https://evil.example/live/dQw4w9WgXcQ'), '');
  assert.equal(youtubeLiveEmbedUrl(''), '');
  assert.equal(
    youtubeWatchUrl(`https://youtu.be/${VALID_ID}`),
    `https://www.youtube.com/watch?v=${VALID_ID}`,
  );
  assert.equal(youtubeWatchUrl('javascript:alert(1)'), '');
});

test('vercel.json CSP allows only youtube-nocookie.com in frame-src without weakening other directives', () => {
  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const headers = vercel.headers[0].headers;
  const csp = headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';
  assert.match(csp, /frame-src[^;]*https:\/\/www\.youtube-nocookie\.com/);
  assert.match(csp, /script-src 'self' https:\/\/challenges\.cloudflare\.com(?: https:\/\/www\.googletagmanager\.com)?;/);
  assert.match(csp, /style-src 'self';/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
});

test('HomePage.tsx conditionally renders the YouTube live iframe only when youtubeLiveEmbedUrl is non-empty', () => {
  const home = fs.readFileSync('src/pages/HomePage.tsx', 'utf8');
  assert.match(home, /const liveEmbedUrl = youtubeLiveEmbedUrl\(youtubeLiveUrl\);/);
  assert.match(home, /liveEmbedUrl\s*\?/);
  assert.match(home, /src=\{liveEmbedUrl\}/);
  assert.match(home, /referrerPolicy="strict-origin-when-cross-origin"/);
  assert.match(home, /allow="autoplay; encrypted-media; picture-in-picture; fullscreen"/);
});

test('AdminPage.tsx guards YouTube live stream saves and has a single form', () => {
  const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
  const matches = admin.match(/admin-yt-url/g) || [];
  assert.equal(matches.length, 2, 'Expected exactly one label htmlFor and one input id for admin-yt-url');
  assert.match(admin, /if \(savingLiveUrl\) return;/);
});
