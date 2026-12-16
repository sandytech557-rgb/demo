import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5001';
const VUS = Number(__ENV.VUS || 50);
const DURATION = __ENV.DURATION || '12s';

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_failed: ['rate<0.05'],
  },
};

const loginDuration = new Trend('login_duration', true);
const browseDuration = new Trend('browse_duration', true);
const searchDuration = new Trend('search_duration', true);
const nearbyDuration = new Trend('nearby_duration', true);
const saveDuration = new Trend('save_duration', true);
const errorRate = new Rate('app_errors');

let vuToken = null;
let vuIp = null;

export function setup() {
  const featRes = http.get(`${BASE_URL}/api/hackathons/featured?limit=10`);
  const featData = featRes.json();
  const hackathons = featData?.hackathons || [];
  return {
    hackathons: hackathons.map((h) => ({ id: h._id, slug: h.slug })),
  };
}

export default function (data) {
  if (!vuIp) {
    // Distribute virtual users across distinct client IPs behind proxy to test realistic multi-user concurrency
    vuIp = `10.${Math.floor(__VU / 65025) % 255}.${Math.floor(__VU / 255) % 255}.${(__VU % 250) + 1}`;
  }

  const baseHeaders = {
    'Content-Type': 'application/json',
    'X-Forwarded-For': vuIp,
  };

  // 1. Login once per VU session (realistic student session) + re-test login on 5% of iterations
  if (!vuToken || __ITER % 20 === 0) {
    const idx = (__VU % 50) + 1;
    const loginRes = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({
        email: `loadstudent${idx}@hacksphere.test`,
        password: 'LoadTest@Password123',
      }),
      { headers: baseHeaders, tags: { endpoint: 'login' } }
    );
    loginDuration.add(loginRes.timings.duration);
    const ok = check(loginRes, {
      'login 200': (r) => r.status === 200,
    });
    errorRate.add(!ok);
    if (loginRes.status === 200) {
      vuToken = loginRes.json('token');
    }
  }

  const authHeaders = {
    ...baseHeaders,
    ...(vuToken ? { Authorization: `Bearer ${vuToken}` } : {}),
  };

  // 2. Browse Featured Hackathons
  const featRes = http.get(`${BASE_URL}/api/hackathons/featured?limit=9`, {
    headers: baseHeaders,
    tags: { endpoint: 'featured' },
  });
  browseDuration.add(featRes.timings.duration);
  errorRate.add(!check(featRes, { 'featured 200': (r) => r.status === 200 }));

  // 3. Search & Filter Hackathons
  const domains = ['AI/ML', 'Web Development', 'Blockchain', 'Cybersecurity'];
  const domain = domains[__VU % domains.length];
  const searchRes = http.get(
    `${BASE_URL}/api/hackathons?domain=${encodeURIComponent(domain)}&sort=highest_prize&limit=12`,
    { headers: baseHeaders, tags: { endpoint: 'search' } }
  );
  searchDuration.add(searchRes.timings.duration);
  errorRate.add(!check(searchRes, { 'search 200': (r) => r.status === 200 }));

  // 4. Nearby Geospatial Lookup
  const cities = [
    ['Pune', 'Maharashtra', '18.5204', '73.8567'],
    ['Bengaluru', 'Karnataka', '12.9716', '77.5946'],
    ['Delhi', 'Delhi', '28.6139', '77.2090'],
    ['Chennai', 'Tamil Nadu', '13.0827', '80.2707'],
  ];
  const [city, state, lat, lng] = cities[__VU % cities.length];
  const nearbyRes = http.get(
    `${BASE_URL}/api/hackathons/nearby?city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}&lat=${lat}&lng=${lng}&radiusKm=100`,
    { headers: baseHeaders, tags: { endpoint: 'nearby' } }
  );
  nearbyDuration.add(nearbyRes.timings.duration);
  errorRate.add(!check(nearbyRes, { 'nearby 200': (r) => r.status === 200 }));

  // 5. Hackathon Details + Save/Unsave Hackathon
  if (data.hackathons.length > 0 && vuToken) {
    const target = data.hackathons[(__VU + __ITER) % data.hackathons.length];
    const detRes = http.get(`${BASE_URL}/api/hackathons/${target.slug}`, {
      headers: authHeaders,
      tags: { endpoint: 'detail' },
    });
    errorRate.add(!check(detRes, { 'detail 200': (r) => r.status === 200 }));

    const saveRes = http.post(`${BASE_URL}/api/student/saved/${target.id}`, '{}', {
      headers: authHeaders,
      tags: { endpoint: 'save' },
    });
    saveDuration.add(saveRes.timings.duration);
    errorRate.add(!check(saveRes, { 'save 200': (r) => r.status === 200 }));
  }

  sleep(0.2);
}
