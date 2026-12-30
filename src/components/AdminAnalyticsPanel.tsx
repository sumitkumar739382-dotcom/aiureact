import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { fetchGaAnalytics, type GaAnalyticsReport } from '../services/api';
import { getGaMeasurementId } from '../services/analytics';

export function AdminAnalyticsPanel({ accessToken }: { accessToken: string }) {
  const [report, setReport] = useState<GaAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const measurementId = getGaMeasurementId();

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchGaAnalytics(accessToken);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        load();
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <section className="fest-card fest-card-pad stack-sm" aria-label="Live Google Analytics">
      <div className="row-between-wrap">
        <div className="row-center">
          <BarChart3 size={18} className="text-primary" aria-hidden="true" />
          <h2 className="m-0 font-display text-base">Live Traffic &amp; Google Analytics</h2>
          {report?.configured ? (
            <span className="pill pill-status-open">
              <span className="status-dot" aria-hidden="true" />
              Live
            </span>
          ) : (
            <span className="pill pill-neutral">
              {measurementId ? 'Tracker Active' : 'Setup Needed'}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error ? (
        <div className="field-error" role="alert">
          {error}
        </div>
      ) : null}

      {report && !report.configured ? (
        <div className="fest-card fest-card-muted fest-card-pad stack-xs text-sm">
          <div className="font-bold">Google Analytics live feed is ready to connect</div>
          <p className="m-0 muted-text">
            {measurementId
              ? `Client tracking is active (${measurementId}). `
              : 'Add VITE_GA_MEASUREMENT_ID (G-...) in Vercel environment variables to start tracking visitors. '}
            To display live GA4 numbers here, deploy the <code>get-ga-analytics</code> Supabase Edge Function and set{' '}
            <code>GA4_PROPERTY_ID</code> and <code>GA4_SERVICE_ACCOUNT_JSON</code> in Supabase Edge Function Secrets.
          </p>
        </div>
      ) : report && report.configured ? (
        <>
          <div className="admin-overview-grid">
            <div className="fest-card fest-card-muted admin-kpi-card">
              <span className="admin-kpi-label">Active Now (30m)</span>
              <span className="admin-kpi-value">{report.realtimeActiveUsers}</span>
            </div>
            <div className="fest-card fest-card-muted admin-kpi-card">
              <span className="admin-kpi-label">Today Views</span>
              <span className="admin-kpi-value">{report.today.pageViews}</span>
            </div>
            <div className="fest-card fest-card-muted admin-kpi-card">
              <span className="admin-kpi-label">7d Visitors</span>
              <span className="admin-kpi-value">{report.last7Days.activeUsers}</span>
            </div>
            <div className="fest-card fest-card-muted admin-kpi-card">
              <span className="admin-kpi-label">7d Pageviews</span>
              <span className="admin-kpi-value">{report.last7Days.pageViews}</span>
            </div>
            <div className="fest-card fest-card-muted admin-kpi-card">
              <span className="admin-kpi-label">7d Sessions</span>
              <span className="admin-kpi-value">{report.last7Days.sessions}</span>
            </div>
          </div>

          <div className="grid-2">
            <div className="fest-card fest-card-muted fest-card-pad stack-xs">
              <div className="font-bold text-sm">Top Pages (Last 7 Days)</div>
              {report.topPages.length === 0 ? (
                <div className="text-xs muted-text">No pageviews recorded yet.</div>
              ) : (
                <div>
                  {report.topPages.map((p) => (
                    <div key={p.path} className="info-line">
                      <span className="info-line-label">{p.path}</span>
                      <span className="info-line-value">{p.views}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="fest-card fest-card-muted fest-card-pad stack-xs">
              <div className="font-bold text-sm">Devices (Last 7 Days)</div>
              {report.devices.length === 0 ? (
                <div className="text-xs muted-text">No device data recorded yet.</div>
              ) : (
                <div>
                  {report.devices.map((d) => (
                    <div key={d.device} className="info-line">
                      <span className="info-line-label uppercase">{d.device}</span>
                      <span className="info-line-value">{d.users}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
