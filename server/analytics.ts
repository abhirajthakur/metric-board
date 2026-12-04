import type { DailyUsage, ServiceAlert, UsageRecord, UsageResponse } from './types.ts';

function mean(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function buildUsageResponse(
  allRecords: UsageRecord[],
  warnings: UsageResponse['warnings'],
  filters: { service?: string; from?: string; to?: string } = {},
): UsageResponse {
  const filtered = allRecords.filter((record) =>
    (!filters.service || record.service === filters.service) &&
    (!filters.from || record.date >= filters.from) &&
    (!filters.to || record.date <= filters.to),
  );
  const requests = filtered.reduce((sum, record) => sum + record.requests, 0);
  const errors = filtered.reduce((sum, record) => sum + record.errors, 0);
  const cost = filtered.reduce((sum, record) => sum + Math.max(0, record.cost_usd), 0);
  const p95Values = filtered.flatMap((record) => record.p95_ms === null ? [] : [record.p95_ms]);
  const dates = filtered.map((record) => record.date).sort();
  const availableDates = allRecords.map((record) => record.date).sort();

  const byDate = new Map<string, DailyUsage>();
  for (const record of filtered) {
    const day = byDate.get(record.date) ?? { date: record.date, requests: 0, errors: 0, cost: 0 };
    day.requests += record.requests;
    day.errors += record.errors;
    day.cost += Math.max(0, record.cost_usd);
    byDate.set(record.date, day);
  }

  const alerts = buildServiceAlerts(allRecords);
  return {
    records: filtered,
    services: [...new Set(allRecords.map((record) => record.service))].sort((a, b) => a.localeCompare(b)),
    warnings,
    range: {
      from: filters.from ?? dates[0] ?? null,
      to: filters.to ?? dates[dates.length - 1] ?? null,
      availableFrom: availableDates[0] ?? null,
      availableTo: availableDates[availableDates.length - 1] ?? null,
      recordCount: filtered.length,
    },
    metrics: {
      requests,
      errors,
      errorRate: requests ? (errors / requests) * 100 : 0,
      cost,
      p95: mean(p95Values),
    },
    daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    alert: alerts[0] ?? null,
    alerts,
  };
}

function buildServiceAlerts(records: UsageRecord[]): ServiceAlert[] {
  const services = [...new Set(records.map((record) => record.service))];
  return services.flatMap((service) => {
    const rows = records.filter((record) => record.service === service).sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length < 10) return [];
    const baseline = rows.slice(-10, -5);
    const recent = rows.slice(-5);
    const oldErrorRate = mean(baseline.map((row) => (row.errors / row.requests) * 100));
    const newErrorRate = mean(recent.map((row) => (row.errors / row.requests) * 100));
    const oldLatency = mean(baseline.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]));
    const newLatency = mean(recent.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]));
    if (oldErrorRate === null || newErrorRate === null || oldLatency === null || newLatency === null) return [];
    const errorChange = oldErrorRate ? ((newErrorRate - oldErrorRate) / oldErrorRate) * 100 : 0;
    const latencyChange = oldLatency ? ((newLatency - oldLatency) / oldLatency) * 100 : 0;
    if (errorChange < 25 && latencyChange < 25) return [];
    const changes = [
      errorChange >= 25 ? `error rate rose ${Math.round(errorChange)}%` : '',
      latencyChange >= 25 ? `p95 latency rose ${Math.round(latencyChange)}%` : '',
    ].filter(Boolean);
    const firstRecent = recent[0].date;
    const lastRecent = recent[recent.length - 1].date;
    return [{
      service,
      title: `${service} is trending worse`,
      message: `${changes.join(' and ')} from ${firstRecent} to ${lastRecent}, compared with the five days before.`,
      errorChange,
      latencyChange,
    }];
  }).sort((a, b) => Math.max(b.errorChange, b.latencyChange) - Math.max(a.errorChange, a.latencyChange));
}
