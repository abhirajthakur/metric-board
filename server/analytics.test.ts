import assert from 'node:assert/strict';
import test from 'node:test';
import { buildUsageResponse } from './analytics.ts';
import { normalizeRows } from './data.ts';
import type { UsageRecord } from './types.ts';

const row = (overrides: Partial<UsageRecord> = {}): UsageRecord => ({
  date: '2026-10-01', service: 'payments-api', region: 'ap-south-1',
  requests: 100, errors: 2, p95_ms: 100, cost_usd: 10, ...overrides,
});

test('removes exact duplicates, keeps unusual service labels, and reports rough edges', () => {
  const { records, warnings } = normalizeRows([
    row(), row(), row({ date: '2026-10-02', p95_ms: null }),
    row({ date: '2026-10-03', cost_usd: -4 }),
    row({ date: '2026-10-04', service: 'Payments-API' }),
  ]);
  assert.equal(records.length, 4);
  assert.ok(records.some((record) => record.service === 'Payments-API'));
  assert.deepEqual(warnings.map((warning) => warning.kind), ['duplicate', 'missing-latency', 'negative-cost', 'unusual-service']);
  assert.deepEqual(records.map((record) => record.date), ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
});

test('applies service/date filters and excludes negative cost from metrics', () => {
  const data = [row(), row({ date: '2026-10-02', requests: 50, errors: 1, cost_usd: -3 }), row({ service: 'search' })];
  const result = buildUsageResponse(data, [], { service: 'payments-api', from: '2026-10-02' });
  assert.equal(result.records.length, 1);
  assert.equal(result.metrics.requests, 50);
  assert.equal(result.metrics.errorRate, 2);
  assert.equal(result.metrics.cost, 0);
  assert.deepEqual(result.daily.map((day) => day.date), ['2026-10-02']);
  assert.deepEqual(result.range, {
    from: '2026-10-02', to: '2026-10-02',
    availableFrom: '2026-10-01', availableTo: '2026-10-02', recordCount: 1,
  });
});

test('builds the service alert from whichever service has worsening data', () => {
  const records = Array.from({ length: 10 }, (_, index) => row({
    date: `2026-10-${String(index + 1).padStart(2, '0')}`,
    service: 'queue-worker',
    requests: 1000,
    errors: index < 5 ? 1 : 4,
    p95_ms: index < 5 ? 100 : 200,
  }));
  const result = buildUsageResponse(records, []);
  assert.equal(result.alert?.service, 'queue-worker');
  assert.equal(result.alert?.title, 'queue-worker is trending worse');
  assert.match(result.alert?.message ?? '', /2026-10-06 to 2026-10-10/);
});
