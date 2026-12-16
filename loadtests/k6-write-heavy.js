import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5001';
const TARGET_VUS = Number(__ENV.VUS || 100);

// Tell k6 that 409 Conflict (already registered) is an expected business response, not a transport failure
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }, 409));

export const options = {
  scenarios: {
    write_heavy: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '3s', target: TARGET_VUS },
        { duration: '10s', target: TARGET_VUS },
        { duration: '2s', target: 0 },
      ],
      gracefulRampDown: '3s',
    },
  },
};

const loginDuration = new Trend('login_duration', true);
const signupDuration = new Trend('signup_duration', true);
const saveDuration = new Trend('save_duration', true);
const registerDuration = new Trend('register_duration', true);
const http429Count = new Counter('http_429_count');
const http500Count = new Counter('http_500_count');
const http503Count = new Counter('http_503_count');

function trackStatus(res) {
  if (res.status === 429) http429Count.add(1);
  if (res.status === 500) http500Count.add(1);
  if (res.status === 503) http503Count.add(1);
}

let vuToken = null;
let vuIp = null;

export function setup() {
  const featRes = http.get(`${BASE_URL}/api/hackathons/featured?limit=15`);
  const hackathons = featRes.json('hackathons') || [];
  return {
    ids: hackathons.map((h) => h._id).filter(Boolean),
  };
}

export default function (data) {
  if (!vuIp) {
    vuIp = `10.${Math.floor(__VU / 65025) % 255}.${Math.floor(__VU / 255) % 255}.${(__VU % 250) + 1}`;
  }

  const baseHeaders = {
    'Content-Type': 'application/json',
    'X-Forwarded-For': vuIp,
  };

  // E. Student login & F. Student signup (5% new signups, rest realistic session logins)
  if (!vuToken && __VU % 20 === 0) {
    const signupRes = http.post(
      `${BASE_URL}/api/auth/register`,
      JSON.stringify({
        fullName: `Staging Student ${__VU}`,
        email: `staging_signup_${__VU}_${__ITER}_${Date.now()}@staging.test`,
        password: 'LoadTest@Password123',
        collegeName: 'Staging Engineering College',
        branch: 'CSE',
      }),
      { headers: baseHeaders, tags: { endpoint: 'signup' } }
    );
    trackStatus(signupRes);
    signupDuration.add(signupRes.timings.duration);
    check(signupRes, { 'signup 201': (r) => r.status === 201 });
    if (signupRes.status === 201) {
      vuToken = signupRes.json('token');
    }
  } else if (!vuToken || __ITER % 10 === 0) {
    const idx = (__VU % 50) + 1;
    const loginRes = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({
        email: `staging_student_${idx}@staging.test`,
        password: 'LoadTest@Password123',
      }),
      { headers: baseHeaders, tags: { endpoint: 'login' } }
    );
    trackStatus(loginRes);
    loginDuration.add(loginRes.timings.duration);
    check(loginRes, { 'login 200': (r) => r.status === 200 });
    if (loginRes.status === 200) {
      vuToken = loginRes.json('token');
    }
  }

  if (vuToken && data.ids.length > 0) {
    const authHeaders = {
      ...baseHeaders,
      Authorization: `Bearer ${vuToken}`,
    };
    const hackathonId = data.ids[(__VU + __ITER) % data.ids.length];

    // G. Save/unsave hackathon
    const saveRes = http.post(`${BASE_URL}/api/student/saved/${hackathonId}`, '{}', {
      headers: authHeaders,
      tags: { endpoint: 'save' },
    });
    trackStatus(saveRes);
    saveDuration.add(saveRes.timings.duration);
    check(saveRes, { 'save 200': (r) => r.status === 200 });

    if (__ITER % 2 === 1) {
      const unsaveRes = http.del(`${BASE_URL}/api/student/saved/${hackathonId}`, null, {
        headers: authHeaders,
        tags: { endpoint: 'unsave' },
      });
      trackStatus(unsaveRes);
    }

    // H. Student registration (201 on first registration, 409 on subsequent duplicate attempt)
    const regRes = http.post(
      `${BASE_URL}/api/student/registrations/${hackathonId}`,
      JSON.stringify({ status: 'registered', teamName: `Team-${__VU}` }),
      { headers: authHeaders, tags: { endpoint: 'registration' } }
    );
    trackStatus(regRes);
    registerDuration.add(regRes.timings.duration);
    check(regRes, { 'registration 201 or 409': (r) => r.status === 201 || r.status === 409 });
  }

  sleep(0.2 + Math.random() * 0.5);
}
