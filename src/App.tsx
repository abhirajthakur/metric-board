import { useEffect, useMemo, useRef, useState } from 'react';
import type { DailyUsage, UsageResponse } from '../server/types.ts';

const number = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fullDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function greetingFor(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning.';
  if (hour >= 12 && hour < 17) return 'Good afternoon.';
  if (hour >= 17 && hour < 21) return 'Good evening.';
  return 'Welcome back.';
}

function UsageChart({ days }: { days: DailyUsage[] }) {
  const points = useMemo(() => {
    if (!days.length) return '';
    const width = 760;
    const height = 210;
    const values = days.map((day) => day.requests);
    const min = Math.min(...values);
    const max = Math.max(...values);
    return values.map((value, index) => {
      const x = 12 + (index / Math.max(1, values.length - 1)) * (width - 24);
      const y = 14 + (1 - (value - min) / Math.max(1, max - min)) * (height - 28);
      return `${x},${y}`;
    }).join(' ');
  }, [days]);

  if (!days.length) return <div className="chart-empty">No usage in this date range.</div>;
  const values = days.map((day) => day.requests);
  const max = Math.max(...values);
  const min = Math.min(...values);

  return (
    <div className="chart-wrap">
      <div className="chart-scale"><span>{number.format(max)}</span><span>{number.format(Math.round((max + min) / 2))}</span><span>{number.format(min)}</span></div>
      <svg className="usage-chart" viewBox="0 0 760 210" role="img" aria-label="Daily requests trend">
        {[14, 105, 196].map((y) => <line key={y} x1="0" x2="760" y1={y} y2={y} className="grid-line" />)}
        <polygon points={`12,210 ${points} 748,210`} className="chart-fill" />
        <polyline points={points} className="chart-line" />
      </svg>
      <div className="chart-dates"><span>{shortDate(days[0].date)}</span><span>{shortDate(days[Math.floor((days.length - 1) / 2)].date)}</span><span>{shortDate(days[days.length - 1].date)}</span></div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<UsageResponse | null>(null);
  const [service, setService] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const rangeInitialized = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const query = new URLSearchParams();
    if (service) query.set('service', service);
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    setLoading(true);
    fetch(`/api/usage?${query.toString()}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load service usage.');
        return response.json() as Promise<UsageResponse>;
      })
      .then((result) => {
        setData(result);
        setError('');
        if (!rangeInitialized.current && result.range.availableFrom && result.range.availableTo) {
          rangeInitialized.current = true;
          setFrom(result.range.availableFrom);
          setTo(result.range.availableTo);
        }
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load service usage.'))
      .finally(() => setLoading(false));
  }, [service, from, to]);

  const serviceRows = useMemo(() => {
    if (!data) return [];
    const grouped = new Map<string, { requests: number; errors: number; cost: number }>();
    for (const record of data.records) {
      const row = grouped.get(record.service) ?? { requests: 0, errors: 0, cost: 0 };
      row.requests += record.requests;
      row.errors += record.errors;
      row.cost += Math.max(0, record.cost_usd);
      grouped.set(record.service, row);
    }
    return [...grouped.entries()].map(([name, row]) => ({ name, ...row, rate: row.requests ? (row.errors / row.requests) * 100 : 0 }))
      .sort((a, b) => b.requests - a.requests);
  }, [data]);

  const dateLabel = data?.range.from && data.range.to
    ? `${fullDate(data.range.from)} – ${fullDate(data.range.to)}`
    : 'No dates available';
  const costWarning = data?.warnings.find((warning) => warning.kind === 'negative-cost');
  const labelWarning = data?.warnings.find((warning) => warning.kind === 'unusual-service');
  const isDefaultRange = from === data?.range.availableFrom && to === data?.range.availableTo;

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Pulse home"><span className="brand-mark">p</span><span>pulse<span className="brand-dot">.</span></span></a>
        <div className="topbar-right"><span className="live-dot" /><span className="topbar-label">SERVICE OPERATIONS</span><span className="top-divider" /><span className="topbar-label">USAGE DATA</span></div>
      </header>

      <div className="content" id="top">
        <section className="page-heading">
          <div><div className="eyebrow">SERVICE HEALTH <span>·</span> OVERVIEW</div><h1>{greetingFor(now.getHours())}</h1><p className="subtitle">Here’s what’s happening across your services.</p></div>
          <div className="date-context"><span className="context-icon">◷</span><span>Reporting window<strong>{dateLabel}</strong></span></div>
        </section>

        <section className="toolbar" aria-label="Usage filters">
          <label className="filter-field service-filter"><span className="filter-caption">SERVICE</span><select value={service} onChange={(event) => setService(event.target.value)}><option value="">All services</option>{data?.services.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          <span className="filter-separator" />
          <label className="filter-field"><span className="filter-caption">FROM</span><input aria-label="Start date" type="date" value={from} min={data?.range.availableFrom ?? undefined} max={data?.range.availableTo ?? undefined} onChange={(event) => setFrom(event.target.value)} /></label>
          <span className="range-dash">→</span>
          <label className="filter-field"><span className="filter-caption">TO</span><input aria-label="End date" type="date" value={to} min={data?.range.availableFrom ?? undefined} max={data?.range.availableTo ?? undefined} onChange={(event) => setTo(event.target.value)} /></label>
          {(service || !isDefaultRange) && <button className="reset-button" onClick={() => { setService(''); setFrom(data?.range.availableFrom ?? ''); setTo(data?.range.availableTo ?? ''); }}>Reset</button>}
          <span className="filter-updated">{loading ? 'Updating…' : `${number.format(data?.range.recordCount ?? 0)} records`}</span>
        </section>

        {data?.alert && <section className="alert-banner"><span className="alert-icon">↗</span><div><div className="alert-kicker">SERVICE TREND <span>·</span> REVIEW</div><p><strong>{data.alert.title}.</strong> {data.alert.message}</p></div><span className="alert-service">{data.alert.service}</span></section>}

        {data?.warnings.length ? <details className="data-notice"><summary><span className="notice-mark">!</span><span>Data quality · {data.warnings.length} checks handled</span><span className="notice-hint">Review details</span><span className="chevron">⌄</span></summary><div className="notice-details">{data.warnings.map((warning) => <p key={warning.kind}><strong>{warning.count} {warning.count === 1 ? 'record' : 'records'}:</strong> {warning.message}</p>)}</div></details> : null}

        {error && <div className="error-state">{error} Check that the API is running, then refresh.</div>}

        <section className="metric-grid" aria-label="Key metrics">
          <article className="metric-card"><div className="metric-label">TOTAL REQUESTS <span className="metric-icon purple">↗</span></div><div className="metric-value">{data ? number.format(data.metrics.requests) : '—'}</div><div className="metric-foot"><span className="metric-dot purple-bg" />{service || 'All services'}</div></article>
          <article className="metric-card"><div className="metric-label">ERROR RATE <span className="metric-icon orange">⌁</span></div><div className="metric-value">{data ? `${data.metrics.errorRate.toFixed(2)}%` : '—'}</div><div className="metric-foot"><span className="metric-dot orange-bg" />{data ? `${number.format(data.metrics.errors)} errors in this period` : 'Loading error data'}</div></article>
          <article className="metric-card"><div className="metric-label">TOTAL COST <span className="metric-icon green">$</span></div><div className="metric-value">{data ? currency.format(data.metrics.cost) : '—'}</div><div className="metric-foot"><span className="metric-dot green-bg" />{costWarning ? `${costWarning.count} negative ${costWarning.count === 1 ? 'entry' : 'entries'} excluded` : 'All recorded costs included'}</div></article>
        </section>

        <section className="main-grid">
          <article className="panel trend-panel"><div className="panel-heading"><div><div className="section-label">TRAFFIC</div><h2>Request volume</h2></div><span className="panel-period">DAILY <span>·</span> REQUESTS</span></div>{data && <UsageChart days={data.daily} />}</article>
          <article className="panel summary-panel"><div className="section-label">AT A GLANCE</div><h2>Service mix</h2><p className="panel-subtitle">Requests by service</p><div className="mix-list">{serviceRows.slice(0, 5).map((row, index) => <div className="mix-row" key={row.name}><div className="mix-label"><span className={`mix-dot mix-${index}`} /><span>{row.name}</span><strong>{((row.requests / Math.max(1, data?.metrics.requests ?? 0)) * 100).toFixed(0)}%</strong></div><div className="mix-track"><span className={`mix-bar mix-${index}`} style={{ width: `${(row.requests / Math.max(1, serviceRows[0]?.requests ?? 1)) * 100}%` }} /></div></div>)}</div><div className="mix-footer"><span>{serviceRows.length} services in view</span><span>{number.format(data?.metrics.requests ?? 0)} requests</span></div></article>
        </section>

        <section className="panel table-panel"><div className="panel-heading table-heading"><div><div className="section-label">BREAKDOWN</div><h2>Services</h2></div><span className="table-count">{serviceRows.length} SERVICES</span></div>{serviceRows.length ? <div className="table-scroll"><table><thead><tr><th>Service</th><th>Requests</th><th>Error rate</th><th>Cost</th><th>Signal</th></tr></thead><tbody>{serviceRows.map((row) => <tr key={row.name}><td><span className="service-name">{row.name}</span>{labelWarning?.services?.includes(row.name) && <span className="small-flag">CHECK LABEL</span>}</td><td>{number.format(row.requests)}</td><td><span className={row.rate > 1 ? 'rate-high' : 'rate-normal'}>{row.rate.toFixed(2)}%</span></td><td>{currency.format(row.cost)}</td><td>{data?.alerts.some((alert) => alert.service === row.name) ? <span className="status status-watch"><span />Watch</span> : <span className="status status-steady"><span />Steady</span>}</td></tr>)}</tbody></table></div> : <div className="empty-table">{loading ? 'Loading services…' : 'No services match these filters.'}</div>}</section>

        <footer className="page-footer"><span>USAGE SNAPSHOT <span>·</span> {number.format(data?.range.recordCount ?? 0)} RECORDS</span><span>{dateLabel}</span></footer>
      </div>
    </main>
  );
}
