import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5001';
const TOKEN = __ENV.TOKEN;
const HACKATHON_ID = __ENV.HACKATHON_ID;

http.setResponseCallback(http.expectedStatuses(201, 409));

const created201 = new Counter('reg_created_201');
const duplicate409 = new Counter('reg_duplicate_409');

export const options = {
  scenarios: {
    simultaneous_reg: {
      executor: 'shared-iterations',
      vus: 200,
      iterations: 600,
      maxDuration: '15s',
    },
  },
};

export default function () {
  const res = http.post(
    `${BASE_URL}/api/student/registrations/${HACKATHON_ID}`,
    JSON.stringify({ status: 'registered', teamName: 'ConcurrentTeam' }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
        'X-Forwarded-For': `10.99.${Math.floor(__VU / 250)}.${(__VU % 250) + 1}`,
      },
    }
  );
  if (res.status === 201) created201.add(1);
  if (res.status === 409) duplicate409.add(1);
  check(res, {
    '201 created or 409 duplicate': (r) => r.status === 201 || r.status === 409,
  });
}
