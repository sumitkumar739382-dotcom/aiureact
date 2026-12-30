import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BarChart3, Globe, Monitor, RefreshCw } from 'lucide-react';
import {
  fetchVercelAnalytics,
  isSupabaseConfigured,
  type VercelAnalyticsBreakdownRow,
  type VercelAnalyticsRange,
  type VercelAnalyticsResponse,
} from '../services/api';
import { isTabActiveAndOnline } from '../utils/polling';

const RANGE_OPTIONS: Array<{ value: VercelAnalyticsRange; label: string }> = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

const REFRESH_INTERVAL_MS = 60_000;

function formatShortTimeLabel(raw: string, granularity: 'hour' | 'day' | undefined): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  if (granularity === 'hour') {
    return parsed.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n);
}

function formatCountryLabel(code: string): string {
  const clean = code.trim();
  if (!clean || clean === 'Unknown') return 'Unknown';
  if (/^[A-Za-z]{2}$/.test(clean) && typeof Intl !== 'undefined' && 'DisplayNames' in Intl) {
    try {
      const display = new Intl.DisplayNames(['en'], { type: 'region' }).of(clean.toUpperCase());
      if (display) return display;
    } catch {
      // fall back to code
    }
  }
  return clean;
}

function formatDeviceLabel(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!clean) return 'Unknown';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function BreakdownList({
  title,
  icon,
  rows,
  formatLabel,
}: {
  title: string;
  icon: ReactNode;
  rows: VercelAnalyticsBreakdownRow[];
  formatLabel?: (value: string) => string;
}) {
  const maxVal = useMemo(
    () => rows.reduce((acc, row) => Math.max(acc, row.pageviews), 1),
    [rows],
  );

  return (
    <div className="fest-card fest-card-muted va-breakdown-card">
      <div className="va-breakdown-head">
        {icon}
        <h3 className="m-0 text-xs va-breakdown-title">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <p className="m-0 text-xs muted-text">No data yet for this period.</p>
      ) : (
        <ul className="va-breakdown-list">
          {rows.map((row) => (
            <li key={row.label} className="va-breakdown-item">
              <div className="va-breakdown-row">
                <span className="va-breakdown-label" title={row.label}>
                  {formatLabel ? formatLabel(row.label) : row.label}
                </span>
                <span className="va-breakdown-val">{formatNumber(row.pageviews)}</span>
              </div>
              <progress className="va-progress" max={maxVal} value={row.pageviews} aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminVercelAnalytics({ accessToken }: { accessToken: string | null }) {
  const [range, setRange] = useState<VercelAnalyticsRange>('7d');
  const [data, setData] = useState<VercelAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const configured = isSupabaseConfigured();

  const loadAnalytics = useCallback(
    async (opts?: { force?: boolean; silent?: boolean }) => {
      if (!configured || !accessToken) return;
      const force = Boolean(opts?.force);
      const silent = Boolean(opts?.silent);
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError('');
      }
      try {
        const res = await fetchVercelAnalytics(accessToken, range, force);
        setData(res);
        setError('');
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Could not load Vercel Web Analytics.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [configured, accessToken, range],
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!configured || !accessToken) return;
    const tick = () => {
      if (isTabActiveAndOnline()) {
        void loadAnalytics({ silent: true });
      }
    };
    const id = window.setInterval(tick, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [configured, accessToken, loadAnalytics]);

  if (!configured || !accessToken) return null;

  const series = data?.series ?? [];
  const maxSeriesVal = series.reduce((acc, p) => Math.max(acc, p.pageviews), 1);
  const chartWidth = 640;
  const chartHeight = 116;
  const barGap = 4;
  const barCount = Math.max(series.length, 1);
  const barWidth = Math.max(4, Math.floor((chartWidth - barGap * (barCount - 1)) / barCount));
  const firstLabel = series.length > 0 ? formatShortTimeLabel(series[0].label, data?.granularity) : '';
  const midLabel = series.length > 2 ? formatShortTimeLabel(series[Math.floor(series.length / 2)].label, data?.granularity) : '';
  const lastLabel = series.length > 1 ? formatShortTimeLabel(series[series.length - 1].label, data?.granularity) : '';

  return (
    <section className="fest-card fest-card-pad va-panel stack-sm" aria-label="Live website analytics">
      <div className="va-header">
        <div className="stack-xs">
          <div className="row-center va-title-row">
            <BarChart3 size={18} className="text-primary" aria-hidden="true" />
            <h2 className="m-0 font-display text-base">Live Web Analytics</h2>
            <span className="pill va-live-pill">Vercel</span>
          </div>
          {data?.fetchedAt ? (
            <span className="text-xs muted-text">
              Updated {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · auto-refreshes every 60s
            </span>
          ) : (
            <span className="text-xs muted-text">Cookieless traffic stats from Vercel Web Analytics</span>
          )}
        </div>

        <div className="row-center va-controls">
          <div className="va-range-group" role="group" aria-label="Analytics date range">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={range === opt.value ? 'va-range-btn active' : 'va-range-btn'}
                aria-pressed={range === opt.value}
                onClick={() => setRange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm va-refresh-btn"
            onClick={() => void loadAnalytics({ force: true, silent: Boolean(data) })}
            disabled={loading || refreshing}
            aria-label="Refresh analytics"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="va-skeleton-grid" aria-live="polite" aria-label="Loading analytics">
          <div className="va-skeleton-box" />
          <div className="va-skeleton-box" />
        </div>
      ) : error ? (
        <div className="inline-alert row-between-wrap" role="alert">
          <span className="text-sm flex-1">{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadAnalytics({ force: true })}>
            Retry
          </button>
        </div>
      ) : data && (!data.configured || !data.enabled) ? (
        <div className="fest-card fest-card-muted fest-card-pad stack-xs">
          <p className="m-0 text-sm font-bold">
            {!data.configured ? 'Connect Vercel Web Analytics' : 'Enable Web Analytics in Vercel'}
          </p>
          <p className="m-0 text-xs muted-text leading-relaxed">{data.message}</p>
        </div>
      ) : data ? (
        <>
          <div className="va-kpi-grid">
            <div className="fest-card fest-card-muted va-kpi">
              <span className="admin-kpi-label">Pageviews</span>
              <span className="admin-kpi-value">{formatNumber(data.totals?.pageviews ?? 0)}</span>
            </div>
            <div className="fest-card fest-card-muted va-kpi">
              <span className="admin-kpi-label">Unique Visitors</span>
              <span className="admin-kpi-value">{formatNumber(data.totals?.visitors ?? 0)}</span>
            </div>
          </div>

          {series.length > 0 ? (
            <div className="va-chart-wrap" role="img" aria-label={`Pageviews trend for last ${range}`}>
              <svg
                className="va-chart-svg"
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                preserveAspectRatio="none"
              >
                {series.map((point, idx) => {
                  const h = Math.max(point.pageviews > 0 ? 5 : 2, Math.round((point.pageviews / maxSeriesVal) * (chartHeight - 8)));
                  const x = idx * (barWidth + barGap);
                  const y = chartHeight - h;
                  const label = formatShortTimeLabel(point.label, data.granularity);
                  return (
                    <rect
                      key={`${point.label}-${idx}`}
                      className="va-chart-bar"
                      x={x}
                      y={y}
                      width={barWidth}
                      height={h}
                      rx={3}
                    >
                      <title>{`${label}: ${formatNumber(point.pageviews)} pageviews, ${formatNumber(point.visitors)} visitors`}</title>
                    </rect>
                  );
                })}
              </svg>
              <div className="va-chart-labels" aria-hidden="true">
                <span>{firstLabel}</span>
                {midLabel ? <span>{midLabel}</span> : null}
                <span>{lastLabel}</span>
              </div>
            </div>
          ) : (
            <p className="m-0 text-xs muted-text">No traffic trend points recorded for this period yet.</p>
          )}

          <div className="va-breakdown-grid">
            <BreakdownList
              title="Top Pages"
              icon={<BarChart3 size={14} className="text-primary" aria-hidden="true" />}
              rows={data.topPages ?? []}
            />
            <BreakdownList
              title="Devices"
              icon={<Monitor size={14} className="text-primary" aria-hidden="true" />}
              rows={data.devices ?? []}
              formatLabel={formatDeviceLabel}
            />
            <BreakdownList
              title="Countries"
              icon={<Globe size={14} className="text-primary" aria-hidden="true" />}
              rows={data.countries ?? []}
              formatLabel={formatCountryLabel}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
