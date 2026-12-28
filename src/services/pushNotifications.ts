import { SUPABASE_ANON_KEY, SUPABASE_URL, VAPID_PUBLIC_KEY } from '../config';
import type { Notice } from '../types';

export type PushSubscriptionState =
  | 'unsupported'
  | 'unconfigured'
  | 'denied'
  | 'enabled'
  | 'prompt';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isPushConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && VAPID_PUBLIC_KEY);
}

export async function getPushSubscriptionState(): Promise<PushSubscriptionState> {
  if (!isPushSupported()) return 'unsupported';
  if (!isPushConfigured()) return 'unconfigured';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'enabled' : 'prompt';
  } catch {
    return 'prompt';
  }
}

async function saveSubscriptionToSupabase(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  const endpoint = String(json.endpoint || '').trim();
  const p256dh = String(json.keys?.p256dh || '').trim();
  const auth = String(json.keys?.auth || '').trim();
  if (!endpoint.startsWith('https://') || !p256dh || !auth) {
    throw new Error('Browser returned an incomplete push subscription.');
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/save_push_subscription`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
      p_user_agent: (navigator.userAgent || '').slice(0, 512) || null,
    }),
  });
  if (!res.ok) {
    throw new Error('Could not save your notification preference right now.');
  }
}

async function deleteSubscriptionFromSupabase(endpoint: string): Promise<void> {
  if (!endpoint || !SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  await fetch(`${SUPABASE_URL}/rest/v1/rpc/delete_push_subscription`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_endpoint: endpoint }),
  });
}

async function ensureServiceWorkerReady(timeoutMs = 10000): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) {
    await navigator.serviceWorker.register('/sw.js');
  }
  return await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      window.setTimeout(
        () => reject(new Error('Notification service worker did not become ready in time.')),
        timeoutMs,
      ),
    ),
  ]);
}

export async function subscribeToNoticePush(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isPushSupported()) {
    return { ok: false, reason: 'Push notifications are not supported in this browser.' };
  }
  if (!isPushConfigured()) {
    return { ok: false, reason: 'Push notifications are not configured yet.' };
  }
  if (Notification.permission === 'denied') {
    return {
      ok: false,
      reason: 'Notifications are blocked in your browser settings. Please allow them to receive new notices.',
    };
  }

  // Only ever called from an explicit user click on "Enable notifications"
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'Notification permission was not granted.',
    };
  }

  try {
    const registration = await ensureServiceWorkerReady();
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      }));

    await saveSubscriptionToSupabase(subscription);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not enable notifications.';
    return { ok: false, reason: message };
  }
}

export async function unsubscribeFromNoticePush(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isPushSupported()) {
    return { ok: false, reason: 'Push notifications are not supported in this browser.' };
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return { ok: true };
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await deleteSubscriptionFromSupabase(endpoint).catch(() => {});
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not turn off notifications.';
    return { ok: false, reason: message };
  }
}

export async function sendNoticePushNotification(
  accessToken: string,
  payload: { noticeId?: string; title: string; body: string; type: Notice['type'] },
): Promise<{ sent: number; removed: number; failed: number }> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !accessToken) {
    throw new Error('Staff session or server configuration is missing.');
  }
  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-notice-push`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      noticeId: payload.noticeId || '',
      title: payload.title.trim(),
      body: payload.body.trim(),
      type: payload.type,
    }),
  });
  const data = (await res.json().catch(() => null)) as
    | { sent?: number; removed?: number; failed?: number; error?: string }
    | null;
  if (!res.ok) {
    throw new Error(data?.error || `Push request failed (${res.status}).`);
  }
  return {
    sent: Number(data?.sent || 0),
    removed: Number(data?.removed || 0),
    failed: Number(data?.failed || 0),
  };
}

export async function syncSavedEventsToPush(savedEventIds: string[]): Promise<void> {
  if (!isPushSupported() || !isPushConfigured()) return;
  if (Notification.permission !== 'granted') return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    if (!sub?.endpoint) return;
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/sync_push_saved_events`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_endpoint: sub.endpoint,
        p_saved_event_ids: savedEventIds.slice(0, 100),
      }),
    });
  } catch {
    // ignore background sync failures
  }
}

export async function showSavedEventReminder(
  event: { id: string; title: string; startTime: string },
  venueName: string,
  minutesUntilStart: number,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const mins = Math.max(1, Math.round(minutesUntilStart));
  const title = `Starting in ${mins} min: ${event.title}`;
  const body = venueName
    ? `${venueName} · Starts at ${event.startTime}`
    : `Starts at ${event.startTime}`;
  const tag = `event-reminder-${event.id}`;
  const url = `/events/${encodeURIComponent(event.id)}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag,
          data: { url },
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/icons/icon-192.png', tag });
    return true;
  } catch {
    return false;
  }
}
