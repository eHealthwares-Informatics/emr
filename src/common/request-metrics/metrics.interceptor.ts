import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { MetricsReporter } from './metrics.reporter';

const SKIP_PATHS = [
  '/health',
  '/metrics',
  '/api/metrics/ingest',
  '/favicon.ico',
  '/api/docs',
];

function clientIp(req: any): string | undefined {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req?.ip || req?.socket?.remoteAddress || undefined;
}

function normaliseRoute(req: any): string {
  const raw: string =
    (req?.route?.path && `${req?.baseUrl || ''}${req.route.path}`) ||
    (req?.originalUrl || req?.url || '').split('?')[0] ||
    '/';
  return raw
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .slice(0, 500);
}

function shouldSkip(req: any): boolean {
  const path = String(req?.originalUrl || req?.url || '').split('?')[0];
  return SKIP_PATHS.some((prefix) => path.startsWith(prefix));
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly reporter: MetricsReporter) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<any>();
    if (shouldSkip(request)) return next.handle();

    const started = process.hrtime.bigint();
    const record = (statusCode?: number) => {
      if (!this.reporter.maybeSample()) return;
      const response = context.switchToHttp().getResponse<any>();
      const user = request.user ?? {};
      this.reporter.enqueue({
        method: String(request.method || 'GET').toUpperCase(),
        route: normaliseRoute(request),
        path: String(request.originalUrl || request.url || '').split('?')[0],
        statusCode: statusCode ?? response?.statusCode ?? 200,
        durationMs: Number(process.hrtime.bigint() - started) / 1_000_000,
        ip: clientIp(request),
        userAgent: request.headers?.['user-agent'],
        userId: user.sub ?? user.id,
        username: user.username,
        organisationId: user.organizationId,
        ts: new Date().toISOString(),
      });
    };

    return next.handle().pipe(
      tap({
        next: () => record(),
        error: (error) => {
          record(
            typeof error?.getStatus === 'function'
              ? error.getStatus()
              : error?.status ?? 500,
          );
        },
      }),
    );
  }
}
