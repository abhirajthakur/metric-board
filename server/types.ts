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
  services?: string[];
}

export interface DailyUsage {
  date: string;
  requests: number;
  errors: number;
  cost: number;
}

export interface ServiceAlert {
  service: string;
  title: string;
  message: string;
  errorChange: number;
  latencyChange: number;
}

export interface UsageResponse {
  records: UsageRecord[];
  services: string[];
  warnings: DataWarning[];
  range: {
    from: string | null;
    to: string | null;
    availableFrom: string | null;
    availableTo: string | null;
    recordCount: number;
  };
  metrics: {
    requests: number;
    errors: number;
    errorRate: number;
    cost: number;
    p95: number | null;
  };
  daily: DailyUsage[];
  alert: ServiceAlert | null;
  alerts: ServiceAlert[];
}
