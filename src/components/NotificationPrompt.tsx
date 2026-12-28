import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getPushSubscriptionState,
  subscribeToNoticePush,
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
  const { consent, consentModalOpen, prefs, showToast } = useApp();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (consent === null || consentModalOpen || isPromptDismissed()) {
      setVisible(false);
      return;
    }
    let active = true;
    void getPushSubscriptionState().then((state) => {
      if (active) setVisible(state === 'prompt');
    });
    return () => {
      active = false;
    };
  }, [consent, consentModalOpen]);

  if (!visible) return null;

  const isHi = prefs.lang === 'hi';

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
        if (next !== 'prompt') {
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
          {isHi
            ? 'कार्यक्रम में बदलाव, महत्वपूर्ण घोषणाएँ और आपातकालीन अपडेट तुरंत पाने के लिए सूचनाएँ चालू करें।'
            : 'Allow notifications to receive instant updates when new festival notices, schedule changes, or alerts are published.'}
        </p>
        <div className="consent-actions">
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
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleDismiss}
            disabled={busy}
          >
            {isHi ? 'अभी नहीं' : 'Not Now'}
          </button>
        </div>
      </div>
    </aside>
  );
}
