import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5001';
const TARGET_VUS = Number(__ENV.VUS || 100);

export const options = {
  scenarios: {
    read_heavy: {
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

const homeDuration = new Trend('home_duration', true);
const featuredDuration = new Trend('featured_duration', true);
const nearbyDuration = new Trend('nearby_duration', true);
const searchDuration = new Trend('search_duration', true);
const detailDuration = new Trend('detail_duration', true);
const http429Count = new Counter('http_429_count');
const http500Count = new Counter('http_500_count');
const http503Count = new Counter('http_503_count');

function trackStatus(res) {
  if (res.status === 429) http429Count.add(1);
  if (res.status === 500) http500Count.add(1);
  if (res.status === 503) http503Count.add(1);
}

export function setup() {
  const featRes = http.get(`${BASE_URL}/api/hackathons/featured?limit=10`);
  const hackathons = featRes.json('hackathons') || [];
  return {
    slugs: hackathons.map((h) => h.slug).filter(Boolean),
  };
}

export default function (data) {
  const headers = {
    'X-Forwarded-For': `10.${Math.floor(__VU / 65025) % 255}.${Math.floor(__VU / 255) % 255}.${(__VU % 250) + 1}`,
  };

  // A. Homepage loading
  const homeRes = http.get(`${BASE_URL}/`, { headers, tags: { endpoint: 'home' } });
  trackStatus(homeRes);
  homeDuration.add(homeRes.timings.duration);
  check(homeRes, { 'home 200': (r) => r.status === 200 });

  // B. Featured hackathon listing
  const featRes = http.get(`${BASE_URL}/api/hackathons/featured?limit=9`, { headers, tags: { endpoint: 'featured' } });
  trackStatus(featRes);
  featuredDuration.add(featRes.timings.duration);
  check(featRes, { 'featured 200': (r) => r.status === 200 });

  // C. Nearby hackathon search
  const cities = [
    ['Pune', 'Maharashtra', '18.5204', '73.8567'],
    ['Bengaluru', 'Karnataka', '12.9716', '77.5946'],
    ['Delhi', 'Delhi', '28.6139', '77.2090'],
    ['Chennai', 'Tamil Nadu', '13.0827', '80.2707'],
  ];
  const [city, state, lat, lng] = cities[__VU % cities.length];
  const nearbyRes = http.get(
    `${BASE_URL}/api/hackathons/nearby?city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}&lat=${lat}&lng=${lng}&radiusKm=100`,
    { headers, tags: { endpoint: 'nearby' } }
  );
  trackStatus(nearbyRes);
  nearbyDuration.add(nearbyRes.timings.duration);
  check(nearbyRes, { 'nearby 200': (r) => r.status === 200 });

  // Search & filter (20 records per page)
  const domains = ['AI/ML', 'Web Development', 'Blockchain', 'Cybersecurity'];
  const domain = domains[__VU % domains.length];
  const searchRes = http.get(
    `${BASE_URL}/api/hackathons?domain=${encodeURIComponent(domain)}&sort=highest_prize&limit=20&page=1`,
    { headers, tags: { endpoint: 'search' } }
  );
  trackStatus(searchRes);
  searchDuration.add(searchRes.timings.duration);
  check(searchRes, { 'search 200': (r) => r.status === 200 });

  // D. Hackathon detail page
  if (data.slugs.length > 0) {
    const slug = data.slugs[(__VU + __ITER) % data.slugs.length];
    const detRes = http.get(`${BASE_URL}/api/hackathons/${slug}`, { headers, tags: { endpoint: 'detail' } });
    trackStatus(detRes);
    detailDuration.add(detRes.timings.duration);
    check(detRes, { 'detail 200': (r) => r.status === 200 });
  }

  // Realistic randomized user think-time
  sleep(0.2 + Math.random() * 0.5);
}
