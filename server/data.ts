import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { DataWarning, UsageRecord } from './types.ts';

const dataPath = fileURLToPath(new URL('../data/service-usage.json', import.meta.url));

export function normalizeRows(input: unknown): { records: UsageRecord[]; warnings: DataWarning[] } {
  if (!Array.isArray(input)) throw new Error('Usage data must be a JSON array.');

  const warnings: DataWarning[] = [];
  const valid: UsageRecord[] = [];
  let missingLatency = 0;
  let negativeCost = 0;
  let unusualService = 0;
  let duplicates = 0;
  const seen = new Set<string>();

  for (const row of input) {
    if (!row || typeof row !== 'object') continue;
    const candidate = row as Record<string, unknown>;
    if (
      typeof candidate.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(candidate.date) ||
      typeof candidate.service !== 'string' ||
      typeof candidate.region !== 'string' ||
      typeof candidate.requests !== 'number' ||
      typeof candidate.errors !== 'number' ||
      !(typeof candidate.p95_ms === 'number' || candidate.p95_ms === null) ||
      typeof candidate.cost_usd !== 'number' ||
      !Number.isFinite(candidate.requests) ||
      !Number.isFinite(candidate.errors) ||
      !Number.isFinite(candidate.cost_usd) ||
      (typeof candidate.p95_ms === 'number' && !Number.isFinite(candidate.p95_ms))
    ) continue;

    const record: UsageRecord = {
      date: candidate.date,
      service: candidate.service,
      region: candidate.region,
      requests: candidate.requests,
      errors: candidate.errors,
      p95_ms: candidate.p95_ms,
      cost_usd: candidate.cost_usd,
    };
    const signature = JSON.stringify(record);
    if (seen.has(signature)) {
      duplicates += 1;
      continue;
    }
    seen.add(signature);
    if (record.p95_ms === null) missingLatency += 1;
    if (record.cost_usd < 0) negativeCost += 1;
    if (record.service === 'Payments-API') unusualService += 1;
    valid.push(record);
  }

  valid.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  if (duplicates) warnings.push({ kind: 'duplicate', message: 'Exact duplicate rows were removed from calculations.', count: duplicates });
  if (missingLatency) warnings.push({ kind: 'missing-latency', message: 'Some records have no p95 latency; those values are left out of latency averages.', count: missingLatency });
  if (negativeCost) warnings.push({ kind: 'negative-cost', message: 'Negative costs are excluded from cost totals.', count: negativeCost });
  if (unusualService) warnings.push({ kind: 'unusual-service', message: 'Payments-API is kept as a separate service label because its identity is uncertain.', count: unusualService });
  return { records: valid, warnings };
}

export function readUsageFile(): { records: UsageRecord[]; warnings: DataWarning[] } {
  return normalizeRows(JSON.parse(readFileSync(dataPath, 'utf8')) as unknown);
}
