declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_SCRIPT_ID = 'kym-ga4-script';
let initializedId = '';

export function getGaMeasurementId(): string {
  const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_GA_MEASUREMENT_ID;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return /^G-[A-Z0-9]+$/i.test(trimmed) ? trimmed : '';
}

export function initGoogleAnalytics(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const measurementId = getGaMeasurementId();
  if (!measurementId) return false;

  if (!window.dataLayer) {
    window.dataLayer = [];
  }
  if (!window.gtag) {
    window.gtag = (...args: unknown[]) => {
      window.dataLayer?.push(args);
    };
  }

  if (initializedId !== measurementId) {
    initializedId = measurementId;
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });
  }

  if (!document.getElementById(GA_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = GA_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }

  return true;
}

export function trackPageView(path: string, title?: string): void {
  if (typeof window === 'undefined') return;
  const measurementId = getGaMeasurementId();
  if (!measurementId) return;

  // Exclude internal staff routes from public visitor counts
  if (path === '/admin' || path.startsWith('/admin/') || path === '/staff-login') {
    return;
  }

  if (!initGoogleAnalytics() || !window.gtag) return;
  window.gtag('event', 'page_view', {
    page_path: path || '/',
    page_title: title || document.title,
    page_location: window.location.href,
  });
}
