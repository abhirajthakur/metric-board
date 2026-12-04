import express from 'express';
import { buildUsageResponse } from './analytics.ts';
import { readUsageFile } from './data.ts';

const app = express();
const port = Number(process.env.API_PORT ?? 3001);

app.get('/api/health', (_request, response) => response.json({ ok: true }));
app.get('/api/usage', (request, response) => {
  try {
    const { records, warnings } = readUsageFile();
    const service = typeof request.query.service === 'string' ? request.query.service : undefined;
    const from = typeof request.query.from === 'string' ? request.query.from : undefined;
    const to = typeof request.query.to === 'string' ? request.query.to : undefined;
    response.json(buildUsageResponse(records, warnings, { service, from, to }));
  } catch (error) {
    response.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load usage data.' });
  }
});

app.listen(port, () => console.log(`Usage API listening on http://localhost:${port}`));
