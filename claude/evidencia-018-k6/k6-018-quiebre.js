// T2551 (Feature 018, Bloque B): escalado de carga controlado para hallar el punto de quiebre.
// Solo instancia local 127.0.0.1 (regla B6). Sin credenciales en el script: la cookie de sesion de prueba
// entra por la variable de entorno COOKIE (usuario de prueba de BD local desechable).
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.TARGET || 'http://127.0.0.1:3299';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) throw new Error('k6 018: el objetivo debe ser http://127.0.0.1:<puerto> (regla B6)');
const COOKIE = __ENV.COOKIE || '';

const stages = [
  { duration: '30s', target: 60 },
  { duration: '30s', target: 200 },
  { duration: '30s', target: 500 },
  { duration: '30s', target: 800 },
  { duration: '30s', target: 1200 },
];

export const options = {
  scenarios: {
    healthz: {
      executor: 'ramping-arrival-rate',
      startRate: 20,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 1500,
      stages,
      exec: 'health',
    },
    pets_auth: {
      executor: 'ramping-arrival-rate',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 800,
      stages: stages.map((s) => ({ duration: s.duration, target: Math.round(s.target / 4) })),
      exec: 'pets',
    },
  },
  thresholds: {
    'http_req_duration{scenario:healthz}': [{ threshold: 'p(95)<500', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_failed{scenario:healthz}': [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_duration{scenario:pets_auth}': ['p(95)<800'],
    'http_req_failed{scenario:pets_auth}': ['rate<0.01'],
  },
};

export function health() {
  const r = http.get(`${BASE}/healthz`, { tags: { scenario: 'healthz' } });
  check(r, { 'healthz 200': (x) => x.status === 200 });
}

export function pets() {
  const r = http.get(`${BASE}/api/pets`, { headers: { Cookie: COOKIE }, tags: { scenario: 'pets_auth' } });
  check(r, { 'pets 200 o 429 controlado': (x) => x.status === 200 || x.status === 429 });
}
