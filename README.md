# Pulse service usage

A small operations dashboard for the supplied 30-day `service-usage.json` snapshot.

## Run it

```sh
pnpm install
pnpm dev
```

Open <http://localhost:5173>. `pnpm dev` starts the Express API on port 3001 and the Vite page on port 5173. The page gets data from `/api/usage` through the Vite proxy.

## What it shows

- Total requests, error rate, and cost for the selected period.
- Daily request volume and a service breakdown.
- Service and date range filters.
- A notice for the service with the strongest recent rise in error rate or p95 latency. It compares the latest five records with the five before them.

## Data handling

The input file is checked into `data/service-usage.json` so the app runs without relying on the original attachment path. The loader removes exact duplicate rows and sorts records by date. Missing latency is kept as missing and omitted from latency averages. Negative cost entries remain visible in the source data but are excluded from cost totals. `Payments-API` stays a separate label and is flagged because the record is unusual and its intended service is uncertain.

Invalid records are skipped. The dashboard shows the counts of the handled data issues under “data checks handled.”

## Checks

```sh
pnpm test
pnpm build
```

## One improvement with more time

I’d add a configurable alert threshold and let the operations team tune what counts as a meaningful service regression.
