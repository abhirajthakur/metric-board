export interface UsageRecord {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
}

export interface DataWarning {
  kind: 'duplicate' | 'missing-latency' | 'negative-cost' | 'unusual-service';
  message: string;
  count: number;
}

export interface DailyUsage {
  date: string;
  requests: number;
  errors: number;
  cost: number;
}

export interface UsageResponse {
  records: UsageRecord[];
  services: string[];
  warnings: DataWarning[];
  metrics: {
    requests: number;
    errors: number;
    errorRate: number;
    cost: number;
    p95: number | null;
  };
  daily: DailyUsage[];
  alert: {
    service: string;
    message: string;
    errorChange: number;
    latencyChange: number;
  } | null;
}
