import type { HelpQueryItem, Notice, PerformanceStatus } from '../types';
import {
  adminCreateNotice,
  adminCreatePerformance,
  adminSaveContact,
  adminSaveDailyBite,
  adminSaveEvent,
  adminSetTeamStatus,
  adminUpdateNotice,
  adminUpdatePerformance,
  adminUpdateVenueStatus,
  submitBugReport,
  submitHelpQuery,
  submitLostFoundReport,
  type SubmitLostFoundPayload,
} from './api';
import {
  isLikelyOfflineError,
  listOfflineItems,
  runWithSyncLock,
  updateOfflineItem,
  type OfflineQueueItem,
} from './offlineQueue';

export interface SyncSummary {
  synced: number;
  duplicates: number;
  failed: number;
  skipped: number;
}

/**
 * Syncs one public Turnstile-protected item using a FRESH Turnstile token.
 * Never bypasses verification.
 */
export async function syncPublicQueueItem(
  item: OfflineQueueItem,
  turnstileToken: string,
): Promise<{ ok: boolean; duplicate?: boolean; error?: string }> {
  if (!turnstileToken) {
    return { ok: false, error: 'Please complete the security verification check first.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await updateOfflineItem(item.id, { status: 'pending_sync', error: 'You are offline.' });
    return { ok: false, error: 'You are offline.' };
  }

  const attempts = (item.attempts || 0) + 1;
  try {
    let result: { id?: string; duplicate?: boolean } = {};
    if (item.kind === 'help_query') {
      result = await submitHelpQuery({
        category: String(item.payload.category || 'other') as HelpQueryItem['category'],
        name: String(item.payload.name || ''),
        phone: String(item.payload.phone || ''),
        university: String(item.payload.university || ''),
        message: String(item.payload.message || ''),
        turnstileToken,
        clientRequestId: item.clientRequestId,
      });
    } else if (item.kind === 'bug_report') {
      result = await submitBugReport({
        summary: String(item.payload.summary || ''),
        description: String(item.payload.description || ''),
        pageUrl: String(item.payload.pageUrl || ''),
        reporterName: String(item.payload.reporterName || ''),
        reporterContact: String(item.payload.reporterContact || ''),
        deviceInfo: String(item.payload.deviceInfo || ''),
        turnstileToken,
        clientRequestId: item.clientRequestId,
      });
    } else if (item.kind === 'lost_found') {
      const file =
        item.fileBlob != null
          ? new File([item.fileBlob], item.fileName || 'photo.jpg', {
              type: item.fileType || item.fileBlob.type || 'image/jpeg',
            })
          : null;
      result = await submitLostFoundReport(
        item.payload as unknown as SubmitLostFoundPayload,
        file,
        turnstileToken,
        item.clientRequestId,
      );
    } else {
      return { ok: false, error: 'Unsupported public queue item.' };
    }

    await updateOfflineItem(item.id, {
      status: result.duplicate ? 'duplicate' : 'synced',
      serverId: result.id || item.serverId,
      error: undefined,
      attempts,
    });
    return { ok: true, duplicate: Boolean(result.duplicate) };
  } catch (err) {
    const offline = isLikelyOfflineError(err);
    const message = err instanceof Error ? err.message : 'Submission failed.';
    await updateOfflineItem(item.id, {
      status: offline ? 'pending_sync' : 'failed',
      error: message,
      attempts,
    });
    return { ok: false, error: message };
  }
}

/**
 * Syncs all queued authenticated Admin Portal items under a cross-tab Web Lock.
 * Stops early if connectivity drops mid-batch.
 */
export async function syncAdminQueue(accessToken: string): Promise<SyncSummary | null> {
  if (!accessToken) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  return runWithSyncLock(async () => {
    const summary: SyncSummary = { synced: 0, duplicates: 0, failed: 0, skipped: 0 };
    const items = await listOfflineItems('admin');
    const pending = items.filter(
      (it) => it.status === 'pending_sync' || it.status === 'failed',
    );

    for (const item of pending) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        summary.skipped += 1;
        break;
      }
      const attempts = (item.attempts || 0) + 1;
      try {
        let duplicate = false;
        let serverId: string | undefined;
        const p = item.payload;

        if (item.kind === 'notice_create') {
          const res = await adminCreateNotice(accessToken, {
            title: String(p.title || ''),
            body: String(p.body || ''),
            type: (String(p.type || 'general') as Notice['type']),
            pinned: Boolean(p.pinned),
            eventId: p.eventId ? String(p.eventId) : null,
            clientRequestId: item.clientRequestId,
          });
          duplicate = Boolean(res?.duplicate);
          serverId = res?.id;
        } else if (item.kind === 'notice_update') {
          await adminUpdateNotice(accessToken, String(p.id || ''), {
            title: String(p.title || ''),
            body: String(p.body || ''),
            type: (String(p.type || 'general') as Notice['type']),
            pinned: Boolean(p.pinned),
            eventId: p.eventId ? String(p.eventId) : null,
          });
        } else if (item.kind === 'daily_bite_save') {
          await adminSaveDailyBite(accessToken, {
            day: Number(p.day || 1),
            headline: String(p.headline || ''),
            summary: String(p.summary || ''),
            highlights: Array.isArray(p.highlights) ? p.highlights.map(String) : [],
          });
        } else if (item.kind === 'event_save') {
          await adminSaveEvent(
            accessToken,
            String(p.id || ''),
            {
              title: String(p.title || ''),
              category: String(p.category || 'Music'),
              description: String(p.description || ''),
              rules: String(p.rules || ''),
              judgingCriteria: String(p.judgingCriteria || ''),
              coordinatorName: String(p.coordinatorName || ''),
              coordinatorPhone: String(p.coordinatorPhone || ''),
            },
            Boolean(p.isNew),
          );
        } else if (item.kind === 'venue_status') {
          await adminUpdateVenueStatus(accessToken, String(p.venueId || ''), String(p.status || 'Open'));
        } else if (item.kind === 'contact_save') {
          await adminSaveContact(
            accessToken,
            {
              id: String(p.id || `contact-${Date.now()}`),
              label: String(p.label || ''),
              phone: String(p.phone || ''),
              position: Number(p.position || 1),
            },
            Boolean(p.isNew),
          );
        } else if (item.kind === 'performance_create') {
          const res = await adminCreatePerformance(accessToken, {
            eventId: String(p.eventId || ''),
            universityName: String(p.universityName || ''),
            contingentId: p.contingentId ? String(p.contingentId) : null,
            position: Number(p.position || 1),
            day: p.day != null ? Number(p.day) : null,
            venueId: p.venueId ? String(p.venueId) : null,
            notes: p.notes ? String(p.notes) : '',
            clientRequestId: item.clientRequestId,
          });
          duplicate = Boolean(res.duplicate);
        } else if (item.kind === 'performance_update') {
          await adminUpdatePerformance(accessToken, String(p.id || ''), {
            universityName: String(p.universityName || ''),
            contingentId: p.contingentId ? String(p.contingentId) : null,
            day: p.day != null ? Number(p.day) : null,
            venueId: p.venueId ? String(p.venueId) : null,
            notes: p.notes ? String(p.notes) : '',
          });
        } else if (item.kind === 'performance_status') {
          await adminSetTeamStatus(
            accessToken,
            String(p.performanceId || ''),
            String(p.status || 'upcoming') as PerformanceStatus,
          );
        } else {
          summary.skipped += 1;
          continue;
        }

        await updateOfflineItem(item.id, {
          status: duplicate ? 'duplicate' : 'synced',
          serverId,
          error: undefined,
          attempts,
        });
        if (duplicate) summary.duplicates += 1;
        else summary.synced += 1;
      } catch (err) {
        const offline = isLikelyOfflineError(err);
        await updateOfflineItem(item.id, {
          status: offline ? 'pending_sync' : 'failed',
          error: err instanceof Error ? err.message : 'Sync failed.',
          attempts,
        });
        if (offline) {
          summary.skipped += 1;
          break;
        }
        summary.failed += 1;
      }
    }

    return summary;
  });
}
