import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react';
import { TURNSTILE_SITE_KEY } from '../config';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, isTurnstileConfigured } from '../services/api';
import {
  clearSyncedOfflineItems,
  listOfflineItems,
  markPublicItemsAwaitingVerification,
  removeOfflineItem,
  subscribeOfflineQueue,
  updateOfflineItem,
  type OfflineQueueItem,
  type OfflineQueueScope,
  type OfflineQueueStatus,
} from '../services/offlineQueue';
import { syncAdminQueue, syncPublicQueueItem } from '../services/offlineSync';

const STATUS_LABELS: Record<OfflineQueueStatus, string> = {
  pending_sync: 'Pending Sync',
  awaiting_verification: 'Awaiting Verification',
  synced: 'Synced',
  failed: 'Failed',
  duplicate: 'Duplicate',
};

const STATUS_PILL_CLASS: Record<OfflineQueueStatus, string> = {
  pending_sync: 'pill pill-saffron-solid',
  awaiting_verification: 'pill pill-saffron-solid',
  synced: 'pill pill-primary',
  failed: 'pill pill-danger',
  duplicate: 'pill pill-secondary',
};

export function OfflineSyncPanel({
  scope,
  accessToken,
  onAdminSynced,
  compactWhenEmpty = true,
}: {
  scope: OfflineQueueScope;
  accessToken?: string | null;
  onAdminSynced?: () => void;
  compactWhenEmpty?: boolean;
}) {
  const { isOnline, showToast } = useApp();
  const [items, setItems] = useState<OfflineQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [activeVerifyId, setActiveVerifyId] = useState<string | null>(null);
  const turnstileRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const loadItems = useCallback(async () => {
    const list = await listOfflineItems(scope);
    setItems(list);
  }, [scope]);

  useEffect(() => {
    void loadItems();
    return subscribeOfflineQueue(() => {
      void loadItems();
    });
  }, [loadItems]);

  // Transition public pending items to awaiting_verification when online;
  // auto-sync authenticated admin queue on reconnect.
  useEffect(() => {
    if (!isOnline) return;
    if (scope === 'public') {
      void markPublicItemsAwaitingVerification();
    } else if (scope === 'admin' && accessToken) {
      let cancelled = false;
      void (async () => {
        const list = await listOfflineItems('admin');
        const hasPending = list.some((it) => it.status === 'pending_sync');
        if (!hasPending || cancelled) return;
        setSyncing(true);
        try {
          const summary = await syncAdminQueue(accessToken);
          if (!cancelled && summary && (summary.synced > 0 || summary.duplicates > 0)) {
            showToast(
              `Synced ${summary.synced} pending update(s)${summary.duplicates ? `, ${summary.duplicates} duplicate(s) skipped` : ''}.`,
              'success',
            );
            onAdminSynced?.();
          }
        } finally {
          if (!cancelled) setSyncing(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [isOnline, scope, accessToken, showToast, onAdminSynced]);

  const awaitingItems = items.filter(
    (it) =>
      it.scope === 'public' &&
      (it.status === 'awaiting_verification' || it.status === 'pending_sync' || it.status === 'failed'),
  );
  const targetVerifyItem =
    awaitingItems.find((it) => it.id === activeVerifyId) || awaitingItems[0] || null;

  // Mount fresh Turnstile widget only when online and verifying a public item
  useEffect(() => {
    const needsCaptcha =
      scope === 'public' &&
      isOnline &&
      Boolean(targetVerifyItem) &&
      isSupabaseConfigured() &&
      isTurnstileConfigured();

    if (!needsCaptcha) {
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
      return;
    }

    const renderWidget = () => {
      if (window.turnstile && turnstileRef.current && !widgetIdRef.current) {
        widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token: string) => setTurnstileToken(token),
          'expired-callback': () => setTurnstileToken(''),
          'error-callback': () => setTurnstileToken(''),
        });
      }
    };

    const timer = window.setTimeout(() => {
      if (window.turnstile) {
        renderWidget();
        return;
      }
      let script = document.querySelector<HTMLScriptElement>('script[data-turnstile="1"]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.turnstile = '1';
        document.head.appendChild(script);
      }
      script.addEventListener('load', renderWidget, { once: true });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [scope, isOnline, targetVerifyItem?.id]);

  const counts = items.reduce(
    (acc, it) => {
      acc[it.status] = (acc[it.status] || 0) + 1;
      return acc;
    },
    { pending_sync: 0, awaiting_verification: 0, synced: 0, failed: 0, duplicate: 0 } as Record<
      OfflineQueueStatus,
      number
    >,
  );

  const handleSyncAdminNow = async () => {
    if (!accessToken || !isOnline || syncing) return;
    setSyncing(true);
    try {
      const summary = await syncAdminQueue(accessToken);
      if (summary) {
        if (summary.synced > 0 || summary.duplicates > 0) {
          showToast(
            `Synced ${summary.synced} item(s)${summary.duplicates ? `, ${summary.duplicates} duplicate(s)` : ''}${summary.failed ? `, ${summary.failed} failed` : ''}.`,
            summary.failed > 0 ? 'warning' : 'success',
          );
          onAdminSynced?.();
        } else if (summary.failed > 0) {
          showToast(`${summary.failed} queued item(s) failed to sync.`, 'error');
        }
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleVerifyPublicItem = async () => {
    if (!targetVerifyItem || !turnstileToken || syncing) return;
    setSyncing(true);
    try {
      const res = await syncPublicQueueItem(targetVerifyItem, turnstileToken);
      if (res.ok) {
        showToast(
          res.duplicate
            ? `"${targetVerifyItem.label}" was already submitted earlier.`
            : `"${targetVerifyItem.label}" verified and submitted!`,
          'success',
        );
      } else {
        showToast(res.error || 'Verification failed. Please try again.', 'error');
      }
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile?.reset) {
        try {
          window.turnstile.reset(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
    } finally {
      setSyncing(false);
    }
  };

  if (compactWhenEmpty && items.length === 0 && isOnline) {
    return null;
  }

  return (
    <section
      className={isOnline ? 'fest-card fest-card-pad offline-sync-panel stack-xs' : 'fest-card fest-card-pad offline-sync-panel is-offline stack-xs'}
      aria-label="Connection and offline sync status"
    >
      <div className="row-between-wrap">
        <div className="row-center offline-sync-status">
          {isOnline ? (
            <>
              <Wifi size={15} className="offline-dot-online" aria-hidden="true" />
              <span className="text-xs font-bold">Online</span>
            </>
          ) : (
            <>
              <WifiOff size={15} className="offline-dot-offline" aria-hidden="true" />
              <span className="text-xs font-bold">You are offline — submissions save locally</span>
            </>
          )}
        </div>

        <div className="row-wrap">
          {counts.pending_sync + counts.awaiting_verification > 0 ? (
            <span className="pill pill-saffron-solid">
              {counts.pending_sync + counts.awaiting_verification} pending
            </span>
          ) : null}
          {counts.synced > 0 ? (
            <span className="pill pill-primary">{counts.synced} synced</span>
          ) : null}
          {counts.duplicate > 0 ? (
            <span className="pill pill-secondary">{counts.duplicate} duplicate</span>
          ) : null}
          {counts.failed > 0 ? (
            <span className="pill pill-danger">{counts.failed} failed</span>
          ) : null}
        </div>
      </div>

      {items.length > 0 ? (
        <>
          <ul className="offline-queue-list">
            {items.map((item) => (
              <li key={item.id} className="offline-queue-row">
                <div className="stack-xs flex-1">
                  <div className="row-wrap">
                    <span className={STATUS_PILL_CLASS[item.status]}>
                      {STATUS_LABELS[item.status]}
                    </span>
                    <span className="text-xs font-bold">{item.label}</span>
                  </div>
                  {item.error ? (
                    <span className="text-xs field-error">{item.error}</span>
                  ) : item.status === 'pending_sync' ? (
                    <span className="text-xs muted-text">
                      Saved on this device — not yet confirmed on the server.
                    </span>
                  ) : item.status === 'awaiting_verification' ? (
                    <span className="text-xs muted-text">
                      Back online — complete the fresh security check below to submit.
                    </span>
                  ) : null}
                </div>

                <div className="row-wrap">
                  {scope === 'public' &&
                  isOnline &&
                  (item.status === 'awaiting_verification' || item.status === 'failed') ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setActiveVerifyId(item.id)}
                    >
                      <ShieldCheck size={13} aria-hidden="true" />
                      Verify
                    </button>
                  ) : null}
                  {scope === 'admin' && isOnline && item.status === 'failed' ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={syncing}
                      onClick={() => {
                        void updateOfflineItem(item.id, { status: 'pending_sync', error: undefined }).then(
                          handleSyncAdminNow,
                        );
                      }}
                    >
                      Retry
                    </button>
                  ) : null}
                  {item.status === 'synced' || item.status === 'duplicate' ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      aria-label={`Remove ${item.label}`}
                      onClick={() => void removeOfflineItem(item.id)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          {scope === 'public' && isOnline && targetVerifyItem ? (
            <div className="offline-verify-box stack-xs">
              <p className="m-0 text-xs font-bold">
                Complete fresh security check to submit: {targetVerifyItem.label}
              </p>
              <div ref={turnstileRef} />
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!turnstileToken || syncing}
                  onClick={() => void handleVerifyPublicItem()}
                >
                  {syncing ? 'Submitting…' : 'Verify & Submit'}
                </button>
              </div>
            </div>
          ) : null}

          <div className="row-wrap">
            {scope === 'admin' &&
            isOnline &&
            counts.pending_sync + counts.failed > 0 ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={syncing}
                onClick={() => void handleSyncAdminNow()}
              >
                <RefreshCw size={13} aria-hidden="true" />
                {syncing ? 'Syncing…' : 'Sync Pending Now'}
              </button>
            ) : null}
            {counts.synced + counts.duplicate > 0 ? (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void clearSyncedOfflineItems(scope)}
              >
                Clear Synced
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
