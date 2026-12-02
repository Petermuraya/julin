import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './server/worker.mjs' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'numero-ventures',
    compatibilityDate: '2026-12-01',
    entrypoint,
    workersDev: true,
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: true,
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: 'numero-ventures-db', id: '1a84dcfc-591c-4bff-ac4f-0bdbde94893a' }),
      PUBLIC_SITE_URL: bindings.text('https://numeroventureltd.co.ke'),
      LOGIN_RATE_LIMIT: bindings.rateLimit({ namespace: '920001', simple: { limit: 8, period: 60 } }),
      PUBLIC_WRITE_RATE_LIMIT: bindings.rateLimit({ namespace: '920002', simple: { limit: 20, period: 60 } }),
      CHAT_RATE_LIMIT: bindings.rateLimit({ namespace: '920003', simple: { limit: 12, period: 60 } }),
    },
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
  },
});
