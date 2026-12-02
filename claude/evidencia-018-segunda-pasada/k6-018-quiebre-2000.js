// T2551 re-ejecución (Feature 018, Bloque B, segunda pasada): escalado controlado por encima de 2 000 req/s para hallar el punto de quiebre.
// Solo instancia local 127.0.0.1 (regla B6). Sin credenciales: los dos endpoints son públicos (healthz y version), así que no hay cookie.
// Pico objetivo: 2 000 req/s en /healthz + 500 req/s en /api/version = 2 500 req/s. Umbrales con abortOnFail para no saturar la máquina.
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.TARGET || 'http://127.0.0.1:3399';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) throw new Error('k6 018: el objetivo debe ser http://127.0.0.1:<puerto> (regla B6)');

const stages = [
  { duration: '20s', target: 500 },
  { duration: '20s', target: 1000 },
  { duration: '20s', target: 1500 },
  { duration: '20s', target: 2000 },
  { duration: '30s', target: 2000 },
];
const versionStages = stages.map((s) => ({ duration: s.duration, target: Math.round(s.target / 4) }));

export const options = {
  scenarios: {
    healthz: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      preAllocatedVUs: 200,
      maxVUs: 2000,
      stages,
      exec: 'health',
    },
    version: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 800,
      stages: versionStages,
      exec: 'version',
    },
  },
  thresholds: {
    'http_req_duration{scenario:healthz}': [{ threshold: 'p(95)<500', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_failed{scenario:healthz}': [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_duration{scenario:version}': ['p(95)<500'],
    'http_req_failed{scenario:version}': ['rate<0.01'],
    dropped_iterations: ['count<1'],
  },
};

export function health() {
  const r = http.get(`${BASE}/healthz`, { tags: { scenario: 'healthz' } });
  check(r, { 'healthz 200': (x) => x.status === 200 });
}

export function version() {
  const r = http.get(`${BASE}/api/version`, { tags: { scenario: 'version' } });
  check(r, { 'version 200': (x) => x.status === 200 });
}
