import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as http from 'node:http';
import * as https from 'node:https';
import { METRICS_SERVICE, type RequestMetricEvent } from './metrics.types';

const MAX_BUFFER = 1000;
const FLUSH_INTERVAL_MS = 5000;

/**
 * Buffers request metrics and periodically posts them to the central collector
 * (rxsoft). Fire-and-forget: collection must never affect request handling.
 */
@Injectable()
export class MetricsReporter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MetricsReporter.name);
  private readonly buffer: RequestMetricEvent[] = [];
  private timer?: ReturnType<typeof setInterval>;

  constructor(@Inject(METRICS_SERVICE) private readonly service: string) {}

  onModuleInit(): void {
    if (!this.enabled()) return;
    this.timer = setInterval(() => this.flush(), FLUSH_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.flush();
  }

  enqueue(event: RequestMetricEvent): void {
    if (!this.enabled()) return;
    if (this.buffer.length >= MAX_BUFFER) this.buffer.shift();
    this.buffer.push(event);
  }

  private enabled(): boolean {
    return process.env.METRICS_ENABLED !== 'false';
  }

  private sampleRate(): number {
    const value = Number(process.env.METRICS_SAMPLE_RATE ?? 1);
    if (!Number.isFinite(value)) return 1;
    return Math.max(0, Math.min(1, value));
  }

  maybeSample(): boolean {
    return Math.random() < this.sampleRate();
  }

  flush(): void {
    if (!this.enabled() || this.buffer.length === 0) return;
    const events = this.buffer.splice(0, this.buffer.length);
    const url = this.collectorUrl();
    if (!url) return;

    const body = JSON.stringify({ service: this.service, events });
    this.postJson(url, body);
  }

  private collectorUrl(): string | undefined {
    const url =
      process.env.METRICS_COLLECTOR_URL ||
      'http://rxsoft:8001/api/metrics/ingest';
    return url?.trim() || undefined;
  }

  private postJson(rawUrl: string, body: string): void {
    try {
      const url = new URL(rawUrl);
      const lib = url.protocol === 'https:' ? https : http;
      const request = lib.request(
        {
          hostname: url.hostname,
          port: url.port || (url.protocol === 'https:' ? 443 : 80),
          path: `${url.pathname}${url.search}`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
            ...(process.env.INTERNAL_API_KEY
              ? { 'x-api-key': process.env.INTERNAL_API_KEY }
              : {}),
          },
          timeout: 4000,
        },
        (response) => {
          response.resume();
        },
      );
      request.on('timeout', () => request.destroy());
      request.on('error', () => {
        // Collector unreachable — drop silently; metrics are best-effort.
      });
      request.write(body);
      request.end();
    } catch {
      // Never surface collector/URL problems to the application.
    }
  }
}
