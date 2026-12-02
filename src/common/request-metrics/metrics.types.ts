export const METRICS_SERVICE = 'REQUEST_METRICS_SERVICE';

export type RequestMetricEvent = {
  method: string;
  route: string;
  path?: string;
  statusCode: number;
  durationMs: number;
  ip?: string;
  userAgent?: string;
  userId?: string;
  username?: string;
  organisationId?: string;
  ts: string;
};
