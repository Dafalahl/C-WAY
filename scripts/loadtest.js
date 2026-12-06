// usage: k6 run -e BASE=https://c-way.vercel.app --summary-export=results/<label>/k6-load.json loadtest.js
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE;
if (!BASE) throw new Error('Set -e BASE=https://url-kamu');

const stages = [
  { duration: '30s', target: 10 },
  { duration: '1m',  target: 20 },
  { duration: '30s', target: 0 },
];

export const options = {
  scenarios: {
    page: { executor: 'ramping-vus', exec: 'page', stages },
    api:  { executor: 'ramping-vus', exec: 'api',  stages },
  },
  thresholds: {
    'http_req_duration{scenario:page}': ['p(95)<500'],
    'http_req_duration{scenario:api}':  ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export function page() {
  const r = http.get(`${BASE}/`);
  check(r, { 'page 200': (x) => x.status === 200 });
  sleep(1);
}

export function api() {
  const r = http.get(`${BASE}/api/traffic`);
  check(r, {
    'api 200': (x) => x.status === 200,
    'api json valid': (x) => { try { JSON.parse(x.body); return true; } catch (e) { return false; } },
  });
  sleep(2);
}
