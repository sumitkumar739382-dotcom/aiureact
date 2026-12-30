import { useEffect, useState } from 'react';
import { Cookie, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Modal } from './ui';

export function ConsentBanner() {
  const {
    consent,
    consentModalOpen,
    setConsentModalOpen,
    acceptAllConsent,
    acceptEssentialConsent,
    navigate,
  } = useApp();

  // Hide banner once user has made a choice or while preferences modal is open
  if (consent !== null || consentModalOpen) return null;

  return (
    <aside
      className="consent-banner"
      role="region"
      aria-label="Cookie and offline caching notice"
    >
      <div className="fest-card fest-card-pad consent-card stack-sm">
        <div className="consent-header">
          <Cookie size={18} className="text-primary" aria-hidden="true" />
          <h2 className="m-0 font-display text-base">Cookie &amp; Offline Caching Notice</h2>
        </div>
        <p className="m-0 text-xs muted-text leading-relaxed">
          No ad trackers. Allow offline caching or keep essential storage only.{' '}
          <a
            href="/privacy"
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              navigate('/privacy');
            }}
          >
            Privacy Policy
          </a>
        </p>
        <div className="consent-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void acceptEssentialConsent()}
          >
            Reject (Essential)
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setConsentModalOpen(true)}
          >
            Manage
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void acceptAllConsent()}
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}

export function ConsentPreferencesModal() {
  const {
    consent,
    consentModalOpen,
    setConsentModalOpen,
    acceptAllConsent,
    acceptEssentialConsent,
    saveCustomConsent,
  } = useApp();

  const [offlineCache, setOfflineCache] = useState(true);
  const [preferences, setPreferences] = useState(true);

  useEffect(() => {
    if (consentModalOpen) {
      setOfflineCache(consent ? consent.offlineCache : true);
      setPreferences(consent ? consent.preferences : true);
    }
  }, [consentModalOpen, consent]);

  return (
    <Modal
      open={consentModalOpen}
      title="Cookie & Caching Preferences"
      onClose={() => setConsentModalOpen(false)}
    >
      <div className="stack-sm">
        <p className="m-0 text-xs muted-text leading-relaxed">
          Choose what this website may store and cache on your device. No advertising or analytics cookies are used (only cookieless Vercel Web Analytics).
        </p>

        <div className="fest-card fest-card-muted fest-card-pad consent-option">
          <div className="stack-xs flex-1">
            <div className="row-center">
              <ShieldCheck size={15} className="text-primary" aria-hidden="true" />
              <span className="font-bold text-sm">Strictly Necessary Storage</span>
            </div>
            <span className="text-xs muted-text">
              Required for your saved events ("My Schedule"), staff sign-in sessions, security lockout, and remembering your consent choice.
            </span>
          </div>
          <span className="pill pill-saffron-solid">Always On</span>
        </div>

        <label className="fest-card fest-card-pad consent-option cursor-pointer">
          <div className="stack-xs flex-1">
            <span className="font-bold text-sm">Offline Caching (Service Worker)</span>
            <span className="text-xs muted-text">
              Caches event schedules, venues, notices, images, and pages so the app loads faster and works offline.
            </span>
          </div>
          <input
            type="checkbox"
            className="consent-checkbox"
            checked={offlineCache}
            onChange={(e) => setOfflineCache(e.target.checked)}
          />
        </label>

        <label className="fest-card fest-card-pad consent-option cursor-pointer">
          <div className="stack-xs flex-1">
            <span className="font-bold text-sm">Local Preferences (localStorage)</span>
            <span className="text-xs muted-text">
              Saves your read notices and local display preferences.
            </span>
          </div>
          <input
            type="checkbox"
            className="consent-checkbox"
            checked={preferences}
            onChange={(e) => setPreferences(e.target.checked)}
          />
        </label>

        <div className="consent-modal-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void acceptEssentialConsent()}
          >
            Essential Only
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void saveCustomConsent({ offlineCache, preferences })}
          >
            Save Selection
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void acceptAllConsent()}
          >
            Accept All
          </button>
        </div>
      </div>
    </Modal>
  );
}
