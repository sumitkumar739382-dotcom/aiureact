/**
 * Public runtime configuration (no secrets here!).
 * Reads VITE_* environment variables with public defaults from the original js/config.js.
 * NEVER put the Supabase service_role key or Turnstile Secret Key in this file.
 */
export const SUPABASE_URL: string = (
  import.meta.env.VITE_SUPABASE_URL ?? 'https://hhiknjektlifiojxmfdh.supabase.co'
).replace(/\/+$/, '');

export const SUPABASE_ANON_KEY: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_tTd1RfHxCYRGehML9kVfXw_0a1uIFFt';

export const DRIVE_UPLOAD_URL: string = (import.meta.env.VITE_DRIVE_UPLOAD_URL ?? '').trim();

export const INTERNAL_EMAIL_DOMAIN = 'aiuBHU.internal';

// Public Cloudflare Turnstile Site Key (safe for browser). NEVER put the Secret Key here.
export const TURNSTILE_SITE_KEY: string = (
  import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '0x4AAAAAAHA9_fD24x5xtODT'
).trim();

// Public Web Push VAPID key (safe for browser). NEVER put VAPID_PRIVATE_KEY here.
export const VAPID_PUBLIC_KEY: string = (
  import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''
).trim();
