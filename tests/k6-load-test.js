import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5001';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 100);
const SCENARIO = __ENV.SCENARIO || 'read_mix'; // 'read_mix' | 'homepage' | 'login'

export const options = {
  scenarios: {
    load_stage: {
      executor: 'ramping-vus',
      startVUs: Math.min(20, TARGET_VUS),
      stages: [
        { duration: '3s', target: TARGET_VUS },
        { duration: '6s', target: TARGET_VUS },
        { duration: '2s', target: 0 },
      ],
      gracefulRampDown: '2s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
  },
};

function vuIp(vu) {
  return `10.${(vu >> 16) & 255}.${(vu >> 8) & 255}.${(vu % 250) + 1}`;
}

export default function () {
  const headers = { 'X-Forwarded-For': vuIp(__VU) };

  if (SCENARIO === 'homepage') {
    const res = http.get(`${BASE_URL}/`, { headers });
    check(res, { 'homepage status 200': (r) => r.status === 200 });
    sleep(0.2);
    return;
  }

  if (SCENARIO === 'login') {
    const payload = JSON.stringify({
      email: __ENV.TEST_EMAIL || 'admin@hacksphere.in',
      password: __ENV.TEST_PASSWORD || 'Admin@HackSphere2026',
    });
    const res = http.post(`${BASE_URL}/api/auth/login`, payload, {
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
    check(res, { 'login status 200': (r) => r.status === 200 });
    sleep(0.5);
    return;
  }

  const pick = __ITER % 4;
  let url = `${BASE_URL}/`;
  if (pick === 1) url = `${BASE_URL}/api/hackathons/featured?limit=6`;
  else if (pick === 2) url = `${BASE_URL}/api/hackathons/explore?search=AI&sort=highest_prize&limit=20`;
  else if (pick === 3) url = `${BASE_URL}/api/hackathons/nearby?city=Delhi&radiusKm=100`;

  const res = http.get(url, { headers });
  check(res, { 'status 200': (r) => r.status === 200 });
  sleep(0.2);
}
