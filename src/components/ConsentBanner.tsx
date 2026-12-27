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
    prefs,
  } = useApp();

  // Hide banner once user has made a choice or while preferences modal is open
  if (consent !== null || consentModalOpen) return null;

  const isHi = prefs.lang === 'hi';

  return (
    <aside
      className="consent-banner"
      role="region"
      aria-label={isHi ? 'कुकी और ऑफ़लाइन कैशिंग सूचना' : 'Cookie and offline caching notice'}
    >
      <div className="fest-card fest-card-pad consent-card stack-sm">
        <div className="consent-header">
          <Cookie size={18} className="text-primary" aria-hidden="true" />
          <h2 className="m-0 font-display text-base">
            {isHi ? 'कुकी एवं ऑफ़लाइन कैशिंग सहमति' : 'Cookie & Offline Caching Notice'}
          </h2>
        </div>
        <p className="m-0 text-xs muted-text leading-relaxed">
          {isHi ? (
            <>
              यह वेबसाइट कोई विज्ञापन कुकी या ट्रैकर उपयोग नहीं करती। केवल आवश्यक स्टोरेज (आपके सहेजे गए कार्यक्रम सहित) हमेशा सक्रिय रहता है। आपकी अनुमति से हम कार्यक्रम, स्थल, सूचनाएँ और चित्र तेज़ लोडिंग व ऑफ़लाइन उपयोग के लिए ब्राउज़र कैश में सहेजते हैं।{' '}
            </>
          ) : (
            <>
              We do not use advertising cookies or third-party trackers. Only essential storage (including your saved events) is always active. With your consent, we cache schedules, venues, notices, and images locally for faster loading and offline access.{' '}
            </>
          )}
          <a
            href="/privacy"
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              navigate('/privacy');
            }}
          >
            {isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}
          </a>
        </p>
        <div className="consent-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void acceptAllConsent()}
          >
            {isHi ? 'सभी स्वीकार करें' : 'Accept All'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void acceptEssentialConsent()}
          >
            {isHi ? 'केवल आवश्यक' : 'Essential Only'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setConsentModalOpen(true)}
          >
            {isHi ? 'प्रबंधित करें' : 'Manage'}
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
    prefs,
  } = useApp();

  const [offlineCache, setOfflineCache] = useState(true);
  const [preferences, setPreferences] = useState(true);

  useEffect(() => {
    if (consentModalOpen) {
      setOfflineCache(consent ? consent.offlineCache : true);
      setPreferences(consent ? consent.preferences : true);
    }
  }, [consentModalOpen, consent]);

  const isHi = prefs.lang === 'hi';

  return (
    <Modal
      open={consentModalOpen}
      title={isHi ? 'कुकी और कैशिंग प्राथमिकताएँ' : 'Cookie & Caching Preferences'}
      onClose={() => setConsentModalOpen(false)}
    >
      <div className="stack-sm">
        <p className="m-0 text-xs muted-text leading-relaxed">
          {isHi
            ? 'चुनें कि यह वेबसाइट आपके डिवाइस पर कौन-सी जानकारी और कैश सहेज सकती है। कोई विज्ञापन या एनालिटिक्स कुकी उपयोग नहीं होती।'
            : 'Choose what this website may store and cache on your device. No advertising or analytics cookies are ever used.'}
        </p>

        <div className="fest-card fest-card-muted fest-card-pad consent-option">
          <div className="stack-xs flex-1">
            <div className="row-center">
              <ShieldCheck size={15} className="text-primary" aria-hidden="true" />
              <span className="font-bold text-sm">
                {isHi ? 'आवश्यक स्टोरेज' : 'Strictly Necessary Storage'}
              </span>
            </div>
            <span className="text-xs muted-text">
              {isHi
                ? 'आपके सहेजे गए कार्यक्रम ("मेरी समय-सारणी"), स्टाफ़ लॉगिन सत्र, सुरक्षा लॉकआउट और आपकी सहमति पसंद के लिए आवश्यक।'
                : 'Required for your saved events ("My Schedule"), staff sign-in sessions, security lockout, and remembering your consent choice.'}
            </span>
          </div>
          <span className="pill pill-saffron-solid">{isHi ? 'हमेशा सक्रिय' : 'Always On'}</span>
        </div>

        <label className="fest-card fest-card-pad consent-option cursor-pointer">
          <div className="stack-xs flex-1">
            <span className="font-bold text-sm">
              {isHi ? 'ऑफ़लाइन कैशिंग (Service Worker)' : 'Offline Caching (Service Worker)'}
            </span>
            <span className="text-xs muted-text">
              {isHi
                ? 'इवेंट समय-सारणी, स्थल, सूचनाएँ, चित्र और पेज ऑफ़लाइन उपलब्ध रखने व तेज़ लोडिंग हेतु कैश करता है।'
                : 'Caches event schedules, venues, notices, images, and pages so the app loads faster and works offline.'}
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
            <span className="font-bold text-sm">
              {isHi ? 'स्थानीय प्राथमिकताएँ (localStorage)' : 'Local Preferences (localStorage)'}
            </span>
            <span className="text-xs muted-text">
              {isHi
                ? 'आपकी पढ़ी गई सूचनाएँ और स्थानीय प्राथमिकताएँ सहेजता है।'
                : 'Saves your read notices and local display preferences.'}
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
            {isHi ? 'केवल आवश्यक' : 'Essential Only'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void saveCustomConsent({ offlineCache, preferences })}
          >
            {isHi ? 'चयन सहेजें' : 'Save Selection'}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void acceptAllConsent()}
          >
            {isHi ? 'सभी स्वीकार करें' : 'Accept All'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
