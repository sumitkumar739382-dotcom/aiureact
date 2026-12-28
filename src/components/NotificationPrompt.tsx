import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getPushSubscriptionState,
  subscribeToNoticePush,
  type PushSubscriptionState,
} from '../services/pushNotifications';

const DISMISSED_KEY = 'kym_2027_push_prompt_dismissed';

function isPromptDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function markPromptDismissed(): void {
  try {
    window.localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function NotificationPrompt() {
  const { consent, consentModalOpen, prefs, pushPromptNonce, showToast } = useApp();
  const [promptState, setPromptState] = useState<PushSubscriptionState | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const triggeredByScheduleSave = pushPromptNonce > 0;
    if (consentModalOpen) {
      setVisible(false);
      return;
    }
    if (!triggeredByScheduleSave && (consent === null || isPromptDismissed())) {
      setVisible(false);
      return;
    }
    let active = true;
    void getPushSubscriptionState().then((state) => {
      if (!active) return;
      setPromptState(state);
      if (triggeredByScheduleSave) {
        setVisible(state === 'prompt' || state === 'denied');
      } else {
        setVisible(state === 'prompt');
      }
    });
    return () => {
      active = false;
    };
  }, [consent, consentModalOpen, pushPromptNonce]);

  if (!visible) return null;

  const isHi = prefs.lang === 'hi';
  const isDenied = promptState === 'denied';

  const handleAllow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await subscribeToNoticePush();
      if (res.ok) {
        setVisible(false);
        showToast(
          isHi ? 'नई सूचनाओं के लिए नोटिफिकेशन चालू हो गए।' : 'Notifications enabled for new notices.',
          'success',
        );
      } else {
        const next = await getPushSubscriptionState();
        setPromptState(next);
        if (next !== 'prompt' && next !== 'denied') {
          setVisible(false);
        }
        showToast(res.reason, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    markPromptDismissed();
    setVisible(false);
  };

  return (
    <aside
      className="consent-banner"
      role="region"
      aria-label={isHi ? 'सूचना अनुमति अनुरोध' : 'Notice notification prompt'}
    >
      <div className="fest-card fest-card-pad consent-card stack-sm">
        <div className="consent-header">
          <Bell size={18} className="text-primary" aria-hidden="true" />
          <h2 className="m-0 font-display text-base">
            {isHi ? 'नई सूचनाओं के लिए अलर्ट पाएं' : 'Get Official Notice Alerts'}
          </h2>
        </div>
        <p className="m-0 text-xs muted-text leading-relaxed">
          {isDenied
            ? isHi
              ? 'आपके ब्राउज़र में सूचनाएँ ब्लॉक हैं। समय-सारणी और सूचना अलर्ट पाने के लिए ब्राउज़र की साइट सेटिंग्स में Notifications को Allow करें।'
              : 'Notifications are currently blocked in your browser. Open your browser site settings (lock icon in the address bar) and set Notifications to Allow for schedule & notice alerts.'
            : isHi
              ? 'कार्यक्रम में बदलाव, महत्वपूर्ण घोषणाएँ और आपातकालीन अपडेट तुरंत पाने के लिए सूचनाएँ चालू करें।'
              : 'Allow notifications to receive instant updates when new festival notices, schedule changes, or alerts are published.'}
        </p>
        <div className="consent-actions">
          {!isDenied ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleAllow()}
              disabled={busy}
            >
              {busy
                ? isHi ? 'सक्रिय हो रहा है…' : 'Enabling…'
                : isHi ? 'अनुमति दें' : 'Allow Notifications'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleDismiss}
            disabled={busy}
          >
            {isDenied
              ? isHi ? 'ठीक है' : 'Got it'
              : isHi ? 'अभी नहीं' : 'Not Now'}
          </button>
        </div>
      </div>
    </aside>
  );
}
