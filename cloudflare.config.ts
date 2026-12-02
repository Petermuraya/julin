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
    },
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
  },
});
