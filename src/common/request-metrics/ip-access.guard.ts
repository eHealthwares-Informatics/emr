import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP } from 'node:net';
import { METRICS_SERVICE } from './metrics.types';

type IpRule = {
  pattern: string;
  action: 'allow' | 'block';
  enabled?: boolean;
  priority?: number;
};

type SecurityConfig = {
  enabled: boolean;
  windowMs: number;
  maxRequests: number;
  rules: IpRule[];
};

const SKIP_PATHS = ['/health', '/metrics', '/api/metrics'];
const DEFAULT_CONFIG: SecurityConfig = {
  enabled: false,
  windowMs: 60_000,
  maxRequests: 100,
  rules: [],
};

function normalizeIp(value: unknown): string {
  if (!value) return '';
  let ip = String(value).trim();
  ip = ip.replace(/^::ffff:/i, '').replace(/%.*$/, '');
  return ip;
}

function requestIp(req: any): string {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return normalizeIp(forwarded.split(',')[0]);
  }
  return normalizeIp(req?.ip || req?.socket?.remoteAddress || '');
}

function ipv4Parts(value: string): number[] | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const numbers = parts.map(Number);
  return numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ? numbers
    : null;
}

function ipv4Long(parts: number[]): number {
  return (
    (((parts[0] << 24) >>> 0) +
      ((parts[1] << 16) >>> 0) +
      ((parts[2] << 8) >>> 0) +
      parts[3]) >>>
    0
  );
}

function matchesCidr4(ip: string, pattern: string): boolean {
  const [network, bitsRaw] = pattern.split('/');
  const bits = Number(bitsRaw);
  const ipParts = ipv4Parts(ip);
  const netParts = ipv4Parts(network);
  if (!ipParts || !netParts || !Number.isInteger(bits) || bits < 0 || bits > 32) {
    return false;
  }
  if (bits === 0) return true;
  const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Long(ipParts) & mask) === (ipv4Long(netParts) & mask);
}

function matchesGlob(ip: string, pattern: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped.split('*').join('.*')}$`, 'i');
  return regex.test(ip);
}

function ipMatches(rawIp: string, rawPattern: string): boolean {
  const ip = normalizeIp(rawIp);
  const pattern = String(rawPattern ?? '').trim();
  if (!ip || !pattern) return false;
  if (pattern.includes('/')) {
    if (pattern.includes(':') || ip.includes(':')) {
      const [network, bitsRaw] = pattern.split('/');
      const bits = Number(bitsRaw);
      if (!network || !Number.isInteger(bits) || bits < 0 || bits > 128) {
        return false;
      }
      if (bits === 0) return true;
      const expand = (value: string): string[] => {
        const [head, tail] = value.toLowerCase().split('::');
        const headParts = head ? head.split(':') : [];
        const tailParts = tail ? tail.split(':') : [];
        const missing = 8 - headParts.length - tailParts.length;
        return [
          ...headParts,
          ...Array.from({ length: Math.max(missing, 0) }, () => '0'),
          ...tailParts,
        ].map((part) => (part || '0').padStart(4, '0'));
      };
      if (!ip.includes(':') || !network.includes(':')) return false;
      const ipParts = expand(ip);
      const netParts = expand(normalizeIp(network));
      if (ipParts.length !== 8 || netParts.length !== 8) return false;
      let remaining = bits;
      for (let i = 0; i < 8 && remaining > 0; i++) {
        const take = Math.min(16, remaining);
        const mask = take === 16 ? 0xffff : (0xffff << (16 - take)) & 0xffff;
        if ((parseInt(ipParts[i], 16) & mask) !== (parseInt(netParts[i], 16) & mask)) {
          return false;
        }
        remaining -= take;
      }
      return true;
    }
    return matchesCidr4(ip, pattern);
  }
  if (pattern.includes('*')) return matchesGlob(ip, pattern);
  return ip.toLowerCase() === normalizeIp(pattern).toLowerCase();
}

function evaluate(ip: string, rules: IpRule[]): 'allow' | 'block' | null {
  const enabled = rules
    .filter((rule) => rule.enabled !== false)
    .slice()
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  const matched = enabled.filter((rule) => ipMatches(ip, rule.pattern));
  if (matched.some((rule) => rule.action === 'block')) return 'block';
  if (matched.some((rule) => rule.action === 'allow')) return 'allow';
  return null;
}

/**
 * Applies the central IP block/allow rules and per-IP throttle to every
 * service. The guard is best-effort: if the collector is unreachable it allows
 * traffic with the last cached config (or no config on first boot).
 */
@Injectable()
export class IpAccessGuard implements CanActivate, OnModuleInit, OnModuleDestroy {
  private config: SecurityConfig = DEFAULT_CONFIG;
  private loaded = false;
  private timer?: ReturnType<typeof setInterval>;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(@Inject(METRICS_SERVICE) private readonly service: string) {}

  onModuleInit(): void {
    if (!this.enabled()) return;
    void this.refresh();
    this.timer = setInterval(() => {
      void this.refresh();
      this.cleanup();
    }, 30_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private enabled(): boolean {
    return process.env.METRICS_IP_GUARD_ENABLED !== 'false';
  }

  private securityUrl(): string | undefined {
    if (process.env.METRICS_SECURITY_URL) return process.env.METRICS_SECURITY_URL;
    const collector =
      process.env.METRICS_COLLECTOR_URL ||
      'http://rxsoft:8001/api/metrics/ingest';
    if (!collector) return undefined;
    return `${collector.replace(/\/ingest\/?$/, '/security-config')}?service=${encodeURIComponent(
      this.service,
    )}`;
  }

  private async refresh(): Promise<void> {
    const url = this.securityUrl();
    if (!url) return;
    try {
      const data = await this.getJson(url);
      if (!data || typeof data !== 'object') return;
      this.config = {
        enabled: Boolean(data.enabled),
        windowMs: Number(data.windowMs) || 60_000,
        maxRequests: Number(data.maxRequests) || 100,
        rules: Array.isArray(data.rules) ? data.rules : [],
      };
      this.loaded = true;
    } catch {
      // Keep last known config.
    }
  }

  private getJson(rawUrl: string): Promise<any> {
    return new Promise((resolve, reject) => {
      try {
        const url = new URL(rawUrl);
        const lib = url.protocol === 'https:' ? https : http;
        const request = lib.get(
          {
            hostname: url.hostname,
            port: url.port || (url.protocol === 'https:' ? 443 : 80),
            path: `${url.pathname}${url.search}`,
            headers: process.env.INTERNAL_API_KEY
              ? { 'x-api-key': process.env.INTERNAL_API_KEY }
              : {},
            timeout: 3000,
          },
          (response) => {
            let body = '';
            response.on('data', (chunk) => {
              body += chunk;
              if (body.length > 1_000_000) request.destroy();
            });
            response.on('end', () => {
              try {
                resolve(JSON.parse(body));
              } catch (error) {
                reject(error);
              }
            });
          },
        );
        request.on('timeout', () => request.destroy());
        request.on('error', reject);
      } catch (error) {
        reject(error);
      }
    });
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.enabled()) return true;
    const request = context.switchToHttp().getRequest<any>();
    const path = String(request?.originalUrl || request?.url || '').split('?')[0];
    if (SKIP_PATHS.some((prefix) => path.startsWith(prefix))) return true;

    const internalKey = process.env.INTERNAL_API_KEY;
    if (internalKey && request?.headers?.['x-api-key'] === internalKey) return true;

    const ip = requestIp(request);
    if (!ip) return true;

    const decision = evaluate(ip, this.config.rules);
    if (decision === 'block') {
      throw new HttpException('Too Many Requests', 429);
    }
    if (decision === 'allow') return true;
    if (!this.config.enabled) return true;

    const now = Date.now();
    const bucket = this.buckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(ip, { count: 1, resetAt: now + this.config.windowMs });
      return true;
    }
    bucket.count += 1;
    if (bucket.count > this.config.maxRequests) {
      throw new HttpException('Too Many Requests', 429);
    }
    return true;
  }
}
