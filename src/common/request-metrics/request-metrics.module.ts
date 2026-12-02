import { DynamicModule, Global, Module, type Provider } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { IpAccessGuard } from './ip-access.guard';
import { MetricsInterceptor } from './metrics.interceptor';
import { MetricsReporter } from './metrics.reporter';
import { METRICS_SERVICE } from './metrics.types';

/**
 * Automatic request metrics for every endpoint + central IP/throttle guard.
 *
 * Add `RequestMetricsModule.forRoot('<service>')` to the app module. For
 * rxsoft pass `{ ipGuard: false }` because it already owns the rate-limit
 * config and its own DB-backed guard.
 */
@Global()
@Module({})
export class RequestMetricsModule {
  static forRoot(
    service: string,
    options: { ipGuard?: boolean } = {},
  ): DynamicModule {
    const providers: Provider[] = [
      { provide: METRICS_SERVICE, useValue: service },
      MetricsReporter,
      MetricsInterceptor,
      IpAccessGuard,
      { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    ];
    if (options.ipGuard !== false) {
      providers.push({ provide: APP_GUARD, useClass: IpAccessGuard });
    }
    return {
      module: RequestMetricsModule,
      providers,
      exports: [MetricsReporter],
    };
  }
}
