import type { DailyUsage, UsageRecord, UsageResponse } from './types.ts';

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

  const byDate = new Map<string, DailyUsage>();
  for (const record of filtered) {
    const day = byDate.get(record.date) ?? { date: record.date, requests: 0, errors: 0, cost: 0 };
    day.requests += record.requests;
    day.errors += record.errors;
    day.cost += Math.max(0, record.cost_usd);
    byDate.set(record.date, day);
  }

  return {
    records: filtered,
    services: [...new Set(allRecords.map((record) => record.service))].sort((a, b) => a.localeCompare(b)),
    warnings,
    metrics: {
      requests,
      errors,
      errorRate: requests ? (errors / requests) * 100 : 0,
      cost,
      p95: mean(p95Values),
    },
    daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    alert: buildSearchAlert(allRecords),
  };
}

function buildSearchAlert(records: UsageRecord[]): UsageResponse['alert'] {
  const search = records.filter((record) => record.service === 'search').sort((a, b) => a.date.localeCompare(b.date));
  if (search.length < 10) return null;
  const baseline = search.slice(-10, -5);
  const recent = search.slice(-5);
  const oldErrorRate = mean(baseline.map((row) => (row.errors / row.requests) * 100));
  const newErrorRate = mean(recent.map((row) => (row.errors / row.requests) * 100));
  const oldLatency = mean(baseline.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]));
  const newLatency = mean(recent.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]));
  if (oldErrorRate === null || newErrorRate === null || oldLatency === null || newLatency === null) return null;
  const errorChange = ((newErrorRate - oldErrorRate) / oldErrorRate) * 100;
  const latencyChange = ((newLatency - oldLatency) / oldLatency) * 100;
  if (errorChange < 25 && latencyChange < 25) return null;
  return {
    service: 'search',
    message: `Search is worsening: error rate is up ${Math.round(errorChange)}% and p95 latency is up ${Math.round(latencyChange)}% over the latest five days vs. the prior five.`,
    errorChange,
    latencyChange,
  };
}
