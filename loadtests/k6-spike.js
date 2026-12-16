import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5001';

export const options = {
  scenarios: {
    traffic_spike: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '2s', target: 100 },   // baseline
        { duration: '1s', target: 2500 },  // sudden spike 1
        { duration: '4s', target: 2500 },
        { duration: '1s', target: 5000 },  // sudden spike 2
        { duration: '4s', target: 5000 },
        { duration: '3s', target: 100 },   // recovery
      ],
      gracefulRampDown: '2s',
    },
  },
};

export default function () {
  const headers = {
    'X-Forwarded-For': `10.${Math.floor(__VU / 65025) % 255}.${Math.floor(__VU / 255) % 255}.${(__VU % 250) + 1}`,
  };
  const r = http.get(`${BASE_URL}/api/hackathons/featured?limit=9`, { headers });
  check(r, {
    '200 or graceful 503/429': (res) => res.status === 200 || res.status === 503 || res.status === 429,
  });
  sleep(0.1);
}
