import mongoose from 'mongoose';
import { GeocodeCache } from '../models/GeocodeCache.js';

const CITY_COORDS = {
  'bengaluru': { lat: 12.9716, lng: 77.5946, city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pinCode: '560001' },
  'bangalore': { lat: 12.9716, lng: 77.5946, city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pinCode: '560001' },
  'pune': { lat: 18.5204, lng: 73.8567, city: 'Pune', district: 'Pune', state: 'Maharashtra', pinCode: '411001' },
  'mumbai': { lat: 19.0760, lng: 72.8777, city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', pinCode: '400001' },
  'navi mumbai': { lat: 19.0330, lng: 73.0297, city: 'Navi Mumbai', district: 'Thane', state: 'Maharashtra', pinCode: '400703' },
  'panvel': { lat: 18.9894, lng: 73.1175, city: 'Panvel', district: 'Raigad', state: 'Maharashtra', pinCode: '410206' },
  'thane': { lat: 19.2183, lng: 72.9781, city: 'Thane', district: 'Thane', state: 'Maharashtra', pinCode: '400601' },
  'nagpur': { lat: 21.1458, lng: 79.0882, city: 'Nagpur', district: 'Nagpur', state: 'Maharashtra', pinCode: '440001' },
  'delhi': { lat: 28.6139, lng: 77.2090, city: 'Delhi', district: 'New Delhi', state: 'Delhi', pinCode: '110001' },
  'new delhi': { lat: 28.6139, lng: 77.2090, city: 'New Delhi', district: 'New Delhi', state: 'Delhi', pinCode: '110001' },
  'gurgaon': { lat: 28.4595, lng: 77.0266, city: 'Gurugram', district: 'Gurugram', state: 'Haryana', pinCode: '122001' },
  'gurugram': { lat: 28.4595, lng: 77.0266, city: 'Gurugram', district: 'Gurugram', state: 'Haryana', pinCode: '122001' },
  'noida': { lat: 28.5355, lng: 77.3910, city: 'Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', pinCode: '201301' },
  'greater noida': { lat: 28.4744, lng: 77.5040, city: 'Greater Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', pinCode: '201310' },
  'faridabad': { lat: 28.4089, lng: 77.3178, city: 'Faridabad', district: 'Faridabad', state: 'Haryana', pinCode: '121001' },
  'ghaziabad': { lat: 28.6692, lng: 77.4538, city: 'Ghaziabad', district: 'Ghaziabad', state: 'Uttar Pradesh', pinCode: '201001' },
  'hyderabad': { lat: 17.3850, lng: 78.4867, city: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', pinCode: '500001' },
  'sangareddy': { lat: 17.6194, lng: 78.0816, city: 'Sangareddy', district: 'Sangareddy', state: 'Telangana', pinCode: '502001' },
  'chennai': { lat: 13.0827, lng: 80.2707, city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pinCode: '600001' },
  'coimbatore': { lat: 11.0168, lng: 76.9558, city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pinCode: '641001' },
  'vellore': { lat: 12.9165, lng: 79.1325, city: 'Vellore', district: 'Vellore', state: 'Tamil Nadu', pinCode: '632001' },
  'tiruchirappalli': { lat: 10.7905, lng: 78.7047, city: 'Tiruchirappalli', district: 'Tiruchirappalli', state: 'Tamil Nadu', pinCode: '620001' },
  'trichy': { lat: 10.7905, lng: 78.7047, city: 'Tiruchirappalli', district: 'Tiruchirappalli', state: 'Tamil Nadu', pinCode: '620001' },
  'madurai': { lat: 9.9252, lng: 78.1198, city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', pinCode: '625001' },
  'kolkata': { lat: 22.5726, lng: 88.3639, city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', pinCode: '700001' },
  'kharagpur': { lat: 22.3460, lng: 87.2320, city: 'Kharagpur', district: 'Paschim Medinipur', state: 'West Bengal', pinCode: '721302' },
  'durgapur': { lat: 23.5204, lng: 87.3119, city: 'Durgapur', district: 'Paschim Bardhaman', state: 'West Bengal', pinCode: '713201' },
  'patna': { lat: 25.5941, lng: 85.1376, city: 'Patna', district: 'Patna', state: 'Bihar', pinCode: '800001' },
  'bhubaneswar': { lat: 20.2961, lng: 85.8245, city: 'Bhubaneswar', district: 'Khordha', state: 'Odisha', pinCode: '751001' },
  'rourkela': { lat: 22.2604, lng: 84.8536, city: 'Rourkela', district: 'Sundargarh', state: 'Odisha', pinCode: '769001' },
  'jaipur': { lat: 26.9124, lng: 75.7873, city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', pinCode: '302001' },
  'pilani': { lat: 28.3670, lng: 75.6030, city: 'Pilani', district: 'Jhunjhunu', state: 'Rajasthan', pinCode: '333031' },
  'jodhpur': { lat: 26.2389, lng: 73.0243, city: 'Jodhpur', district: 'Jodhpur', state: 'Rajasthan', pinCode: '342001' },
  'udaipur': { lat: 24.5854, lng: 73.7125, city: 'Udaipur', district: 'Udaipur', state: 'Rajasthan', pinCode: '313001' },
  'ahmedabad': { lat: 23.0225, lng: 72.5714, city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', pinCode: '380001' },
  'gandhinagar': { lat: 23.2156, lng: 72.6369, city: 'Gandhinagar', district: 'Gandhinagar', state: 'Gujarat', pinCode: '382010' },
  'surat': { lat: 21.1702, lng: 72.8311, city: 'Surat', district: 'Surat', state: 'Gujarat', pinCode: '395001' },
  'vadodara': { lat: 22.3072, lng: 73.1812, city: 'Vadodara', district: 'Vadodara', state: 'Gujarat', pinCode: '390001' },
  'chandigarh': { lat: 30.7333, lng: 76.7794, city: 'Chandigarh', district: 'Chandigarh', state: 'Chandigarh', pinCode: '160001' },
  'mohali': { lat: 30.7046, lng: 76.7179, city: 'Mohali', district: 'SAS Nagar', state: 'Punjab', pinCode: '160055' },
  'jalandhar': { lat: 31.3260, lng: 75.5762, city: 'Jalandhar', district: 'Jalandhar', state: 'Punjab', pinCode: '144001' },
  'patiala': { lat: 30.3398, lng: 76.3869, city: 'Patiala', district: 'Patiala', state: 'Punjab', pinCode: '147001' },
  'indore': { lat: 22.7196, lng: 75.8577, city: 'Indore', district: 'Indore', state: 'Madhya Pradesh', pinCode: '452001' },
  'bhopal': { lat: 23.2599, lng: 77.4126, city: 'Bhopal', district: 'Bhopal', state: 'Madhya Pradesh', pinCode: '462001' },
  'lucknow': { lat: 26.8467, lng: 80.9462, city: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh', pinCode: '226001' },
  'kanpur': { lat: 26.4499, lng: 80.3319, city: 'Kanpur', district: 'Kanpur Nagar', state: 'Uttar Pradesh', pinCode: '208001' },
  'varanasi': { lat: 25.3176, lng: 82.9739, city: 'Varanasi', district: 'Varanasi', state: 'Uttar Pradesh', pinCode: '221001' },
  'prayagraj': { lat: 25.4358, lng: 81.8463, city: 'Prayagraj', district: 'Prayagraj', state: 'Uttar Pradesh', pinCode: '211001' },
  'allahabad': { lat: 25.4358, lng: 81.8463, city: 'Prayagraj', district: 'Prayagraj', state: 'Uttar Pradesh', pinCode: '211001' },
  'roorkee': { lat: 29.8543, lng: 77.8880, city: 'Roorkee', district: 'Haridwar', state: 'Uttarakhand', pinCode: '247667' },
  'dehradun': { lat: 30.3165, lng: 78.0322, city: 'Dehradun', district: 'Dehradun', state: 'Uttarakhand', pinCode: '248001' },
  'guwahati': { lat: 26.1445, lng: 91.7362, city: 'Guwahati', district: 'Kamrup Metro', state: 'Assam', pinCode: '781001' },
  'kochi': { lat: 9.9312, lng: 76.2673, city: 'Kochi', district: 'Ernakulam', state: 'Kerala', pinCode: '682001' },
  'thiruvananthapuram': { lat: 8.5241, lng: 76.9366, city: 'Thiruvananthapuram', district: 'Thiruvananthapuram', state: 'Kerala', pinCode: '695001' },
  'kozhikode': { lat: 11.2588, lng: 75.7804, city: 'Kozhikode', district: 'Kozhikode', state: 'Kerala', pinCode: '673001' },
  'visakhapatnam': { lat: 17.6868, lng: 83.2185, city: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', pinCode: '530001' },
  'vijayawada': { lat: 16.5062, lng: 80.6480, city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', pinCode: '520001' },
  'tirupati': { lat: 13.6288, lng: 79.4192, city: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', pinCode: '517501' },
  'warangal': { lat: 17.9689, lng: 79.5941, city: 'Warangal', district: 'Hanumakonda', state: 'Telangana', pinCode: '506001' },
  'mysuru': { lat: 12.2958, lng: 76.6394, city: 'Mysuru', district: 'Mysuru', state: 'Karnataka', pinCode: '570001' },
  'mysore': { lat: 12.2958, lng: 76.6394, city: 'Mysuru', district: 'Mysuru', state: 'Karnataka', pinCode: '570001' },
  'manipal': { lat: 13.3525, lng: 74.7928, city: 'Manipal', district: 'Udupi', state: 'Karnataka', pinCode: '576104' },
  'mangaluru': { lat: 12.9141, lng: 74.8560, city: 'Mangaluru', district: 'Dakshina Kannada', state: 'Karnataka', pinCode: '575001' },
  'surathkal': { lat: 13.0108, lng: 74.7943, city: 'Surathkal', district: 'Dakshina Kannada', state: 'Karnataka', pinCode: '575025' },
  'raipur': { lat: 21.2514, lng: 81.6296, city: 'Raipur', district: 'Raipur', state: 'Chhattisgarh', pinCode: '492001' },
  'ranchi': { lat: 23.3441, lng: 85.3096, city: 'Ranchi', district: 'Ranchi', state: 'Jharkhand', pinCode: '834001' },
  'jamshedpur': { lat: 22.8046, lng: 86.2029, city: 'Jamshedpur', district: 'East Singhbhum', state: 'Jharkhand', pinCode: '831001' },
  'dhanbad': { lat: 23.7957, lng: 86.4304, city: 'Dhanbad', district: 'Dhanbad', state: 'Jharkhand', pinCode: '826001' },
  'hamirpur': { lat: 31.6862, lng: 76.5213, city: 'Hamirpur', district: 'Hamirpur', state: 'Himachal Pradesh', pinCode: '177001' },
  'mandi': { lat: 31.7088, lng: 76.9320, city: 'Mandi', district: 'Mandi', state: 'Himachal Pradesh', pinCode: '175001' },
  'shimla': { lat: 31.1048, lng: 77.1734, city: 'Shimla', district: 'Shimla', state: 'Himachal Pradesh', pinCode: '171001' },
  'goa': { lat: 15.4909, lng: 73.8278, city: 'Panaji', district: 'North Goa', state: 'Goa', pinCode: '403001' },
  'panaji': { lat: 15.4909, lng: 73.8278, city: 'Panaji', district: 'North Goa', state: 'Goa', pinCode: '403001' },
  'vasco': { lat: 15.3982, lng: 73.8113, city: 'Vasco da Gama', district: 'South Goa', state: 'Goa', pinCode: '403802' },
  'puducherry': { lat: 11.9416, lng: 79.8083, city: 'Puducherry', district: 'Puducherry', state: 'Puducherry', pinCode: '605001' },
  'pondicherry': { lat: 11.9416, lng: 79.8083, city: 'Puducherry', district: 'Puducherry', state: 'Puducherry', pinCode: '605001' },
  'silchar': { lat: 24.8333, lng: 92.7789, city: 'Silchar', district: 'Cachar', state: 'Assam', pinCode: '788001' },
  'agartala': { lat: 23.8315, lng: 91.2868, city: 'Agartala', district: 'West Tripura', state: 'Tripura', pinCode: '799001' },
  'shillong': { lat: 25.5788, lng: 91.8933, city: 'Shillong', district: 'East Khasi Hills', state: 'Meghalaya', pinCode: '793001' },
  'srinagar': { lat: 34.0837, lng: 74.7973, city: 'Srinagar', district: 'Srinagar', state: 'Jammu and Kashmir', pinCode: '190001' },
  'jammu': { lat: 32.7266, lng: 74.8570, city: 'Jammu', district: 'Jammu', state: 'Jammu and Kashmir', pinCode: '180001' },
  'kurukshetra': { lat: 29.9695, lng: 76.8783, city: 'Kurukshetra', district: 'Kurukshetra', state: 'Haryana', pinCode: '136118' },
  'sonipat': { lat: 28.9931, lng: 77.0151, city: 'Sonipat', district: 'Sonipat', state: 'Haryana', pinCode: '131001' },
  'rohtak': { lat: 28.8955, lng: 76.6066, city: 'Rohtak', district: 'Rohtak', state: 'Haryana', pinCode: '124001' },
  'nashik': { lat: 19.9975, lng: 73.7898, city: 'Nashik', district: 'Nashik', state: 'Maharashtra', pinCode: '422001' },
  'aurangabad': { lat: 19.8762, lng: 75.3433, city: 'Chhatrapati Sambhajinagar', district: 'Aurangabad', state: 'Maharashtra', pinCode: '431001' },
  'kolhapur': { lat: 16.7050, lng: 74.2433, city: 'Kolhapur', district: 'Kolhapur', state: 'Maharashtra', pinCode: '416001' },
  'bhilai': { lat: 21.1938, lng: 81.3509, city: 'Bhilai', district: 'Durg', state: 'Chhattisgarh', pinCode: '490001' },
  'siliguri': { lat: 26.7271, lng: 88.3953, city: 'Siliguri', district: 'Darjeeling', state: 'West Bengal', pinCode: '734001' },
  'kalyani': { lat: 22.9751, lng: 88.4345, city: 'Kalyani', district: 'Nadia', state: 'West Bengal', pinCode: '741235' },
  'kota': { lat: 25.2138, lng: 75.8648, city: 'Kota', district: 'Kota', state: 'Rajasthan', pinCode: '324001' },
  'guntur': { lat: 16.3067, lng: 80.4365, city: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', pinCode: '522001' },
  'kottayam': { lat: 9.5916, lng: 76.5222, city: 'Kottayam', district: 'Kottayam', state: 'Kerala', pinCode: '686001' },
  'palakkad': { lat: 10.7867, lng: 76.6548, city: 'Palakkad', district: 'Palakkad', state: 'Kerala', pinCode: '678001' },
};

const STATE_COORDS = {
  'maharashtra': { lat: 19.0760, lng: 72.8777 },
  'karnataka': { lat: 12.9716, lng: 77.5946 },
  'delhi': { lat: 28.6139, lng: 77.2090 },
  'haryana': { lat: 28.4595, lng: 77.0266 },
  'uttar pradesh': { lat: 26.8467, lng: 80.9462 },
  'tamil nadu': { lat: 13.0827, lng: 80.2707 },
  'telangana': { lat: 17.3850, lng: 78.4867 },
  'west bengal': { lat: 22.5726, lng: 88.3639 },
  'bihar': { lat: 25.5941, lng: 85.1376 },
  'odisha': { lat: 20.2961, lng: 85.8245 },
  'rajasthan': { lat: 26.9124, lng: 75.7873 },
  'gujarat': { lat: 23.0225, lng: 72.5714 },
  'punjab': { lat: 30.7333, lng: 76.7794 },
  'chandigarh': { lat: 30.7333, lng: 76.7794 },
  'madhya pradesh': { lat: 23.2599, lng: 77.4126 },
  'kerala': { lat: 9.9312, lng: 76.2673 },
  'andhra pradesh': { lat: 16.5062, lng: 80.6480 },
  'jharkhand': { lat: 23.3441, lng: 85.3096 },
  'assam': { lat: 26.1445, lng: 91.7362 },
  'uttarakhand': { lat: 30.3165, lng: 78.0322 },
  'chhattisgarh': { lat: 21.2514, lng: 81.6296 },
  'himachal pradesh': { lat: 31.6862, lng: 76.5213 },
  'goa': { lat: 15.4909, lng: 73.8278 },
  'puducherry': { lat: 11.9416, lng: 79.8083 },
  'pondicherry': { lat: 11.9416, lng: 79.8083 },
  'tripura': { lat: 23.8315, lng: 91.2868 },
  'meghalaya': { lat: 25.5788, lng: 91.8933 },
  'jammu and kashmir': { lat: 32.7266, lng: 74.8570 },
  'jammu & kashmir': { lat: 32.7266, lng: 74.8570 },
};

// Map Indian postal 2-digit PIN prefixes cleanly when offline fallback is needed for PIN codes
const PIN_PREFIX_COORDS = {
  '11': CITY_COORDS['new delhi'],
  '12': CITY_COORDS['gurugram'],
  '14': CITY_COORDS['jalandhar'],
  '16': CITY_COORDS['chandigarh'],
  '20': CITY_COORDS['noida'],
  '21': CITY_COORDS['prayagraj'],
  '22': CITY_COORDS['lucknow'],
  '24': CITY_COORDS['dehradun'],
  '30': CITY_COORDS['jaipur'],
  '31': CITY_COORDS['udaipur'],
  '33': CITY_COORDS['pilani'],
  '34': CITY_COORDS['jodhpur'],
  '38': CITY_COORDS['ahmedabad'],
  '39': CITY_COORDS['surat'],
  '40': CITY_COORDS['mumbai'],
  '41': CITY_COORDS['pune'],
  '44': CITY_COORDS['nagpur'],
  '45': CITY_COORDS['indore'],
  '46': CITY_COORDS['bhopal'],
  '49': CITY_COORDS['raipur'],
  '50': CITY_COORDS['hyderabad'],
  '51': CITY_COORDS['tirupati'],
  '52': CITY_COORDS['vijayawada'],
  '53': CITY_COORDS['visakhapatnam'],
  '56': CITY_COORDS['bengaluru'],
  '57': CITY_COORDS['mangaluru'],
  '60': CITY_COORDS['chennai'],
  '62': CITY_COORDS['tiruchirappalli'],
  '63': CITY_COORDS['vellore'],
  '64': CITY_COORDS['coimbatore'],
  '67': CITY_COORDS['kozhikode'],
  '68': CITY_COORDS['kochi'],
  '69': CITY_COORDS['thiruvananthapuram'],
  '70': CITY_COORDS['kolkata'],
  '71': CITY_COORDS['durgapur'],
  '72': CITY_COORDS['kharagpur'],
  '75': CITY_COORDS['bhubaneswar'],
  '76': CITY_COORDS['rourkela'],
  '78': CITY_COORDS['guwahati'],
  '80': CITY_COORDS['patna'],
  '82': CITY_COORDS['dhanbad'],
  '83': CITY_COORDS['ranchi'],
};

const MAX_GEOCODE_CACHE = 2000;
const geocodeCache = new Map();
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function setMemCache(key, value) {
  if (geocodeCache.size >= MAX_GEOCODE_CACHE) {
    const oldest = geocodeCache.keys().next().value;
    if (oldest !== undefined) geocodeCache.delete(oldest);
  }
  geocodeCache.set(key, value);
}

async function readPersistentCache(key) {
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  if (mongoose.connection.readyState !== 1) return null;
  try {
    const doc = await GeocodeCache.findOne({ key, expiresAt: { $gt: new Date() } })
      .maxTimeMS(1500)
      .lean();
    if (doc?.payload) {
      setMemCache(key, doc.payload);
      return doc.payload;
    }
  } catch {
    // Non-fatal cache miss
  }
  return null;
}

async function writePersistentCache(key, kind, payload, provider = 'local') {
  setMemCache(key, payload);
  if (mongoose.connection.readyState !== 1) return;
  try {
    await GeocodeCache.updateOne(
      { key },
      {
        $set: {
          key,
          kind,
          payload,
          provider,
          expiresAt: new Date(Date.now() + CACHE_TTL_MS),
        },
      },
      { upsert: true }
    ).maxTimeMS(2000);
  } catch {
    // Non-fatal cache write failure
  }
}

export function getActiveGeocoderProvider() {
  if (process.env.LOCATIONIQ_API_KEY) return 'locationiq';
  if (process.env.OPENCAGE_API_KEY) return 'opencage';
  if (process.env.GOOGLE_MAPS_API_KEY) return 'google';
  return 'local-dataset';
}

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function lookupLocalCoords(city = '', state = '', pinCode = '') {
  const c = (city || '').trim().toLowerCase();
  const s = (state || '').trim().toLowerCase();
  const p = String(pinCode || '').trim();

  if (c && CITY_COORDS[c]) {
    return { ...CITY_COORDS[c], country: 'India', source: 'local-city' };
  }
  for (const key of Object.keys(CITY_COORDS)) {
    if (c && (c.includes(key) || key.includes(c))) {
      return { ...CITY_COORDS[key], country: 'India', source: 'local-city-partial' };
    }
  }
  if (/^\d{6}$/.test(p) && PIN_PREFIX_COORDS[p.slice(0, 2)]) {
    const base = PIN_PREFIX_COORDS[p.slice(0, 2)];
    return {
      ...base,
      city: city || base.city,
      state: state || base.state,
      pinCode: p,
      country: 'India',
      source: 'local-pin-prefix',
    };
  }
  if (s && STATE_COORDS[s]) {
    return { ...STATE_COORDS[s], city: city || '', state, district: '', pinCode: p, country: 'India', source: 'local-state' };
  }
  return null;
}

function reverseLookupLocalNearest(lat, lng) {
  let best = null;
  let bestDist = Infinity;
  for (const entry of Object.values(CITY_COORDS)) {
    const d = haversineDistanceKm(lat, lng, entry.lat, entry.lng);
    if (d != null && d < bestDist) {
      bestDist = d;
      best = entry;
    }
  }
  if (best && bestDist <= 120) {
    return {
      lat,
      lng,
      city: best.city,
      district: best.district || '',
      state: best.state,
      pinCode: '',
      country: 'India',
      source: 'local-nearest-city',
    };
  }
  return null;
}

async function queryProductionForwardProvider(searchStr, { city = '', state = '', pinCode = '' }) {
  // 1. LocationIQ (commercial quota / dedicated endpoints)
  if (process.env.LOCATIONIQ_API_KEY) {
    const url = `https://us1.locationiq.com/v1/search?key=${encodeURIComponent(
      process.env.LOCATIONIQ_API_KEY
    )}&q=${encodeURIComponent(searchStr)}&format=json&addressdetails=1&countrycodes=in&limit=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0]) {
        const top = rows[0];
        const addr = top.address || {};
        return {
          lat: parseFloat(top.lat),
          lng: parseFloat(top.lon),
          city: addr.city || addr.town || addr.village || city || '',
          district: addr.state_district || addr.county || '',
          state: addr.state || state || '',
          pinCode: addr.postcode || pinCode || '',
          country: addr.country || 'India',
          source: 'locationiq',
        };
      }
    }
  }

  // 2. OpenCage Geocoder
  if (process.env.OPENCAGE_API_KEY) {
    const url = `https://api.opencagedata.com/geocode/v1/json?key=${encodeURIComponent(
      process.env.OPENCAGE_API_KEY
    )}&q=${encodeURIComponent(searchStr)}&countrycode=in&limit=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const top = data?.results?.[0];
      if (top?.geometry) {
        const c = top.components || {};
        return {
          lat: Number(top.geometry.lat),
          lng: Number(top.geometry.lng),
          city: c.city || c.town || c.village || city || '',
          district: c.state_district || c.county || '',
          state: c.state || state || '',
          pinCode: c.postcode || pinCode || '',
          country: c.country || 'India',
          source: 'opencage',
        };
      }
    }
  }

  // 3. Google Maps Geocoding API
  if (process.env.GOOGLE_MAPS_API_KEY) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      searchStr
    )}&region=in&key=${encodeURIComponent(process.env.GOOGLE_MAPS_API_KEY)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const top = data?.results?.[0];
      if (top?.geometry?.location) {
        const comps = top.address_components || [];
        const pick = (t) => comps.find((c) => c.types.includes(t))?.long_name || '';
        return {
          lat: Number(top.geometry.location.lat),
          lng: Number(top.geometry.location.lng),
          city: pick('locality') || pick('administrative_area_level_3') || city || '',
          district: pick('administrative_area_level_2') || '',
          state: pick('administrative_area_level_1') || state || '',
          pinCode: pick('postal_code') || pinCode || '',
          country: pick('country') || 'India',
          source: 'google-maps',
        };
      }
    }
  }

  return null;
}

async function queryProductionReverseProvider(lat, lng) {
  // 1. LocationIQ Reverse
  if (process.env.LOCATIONIQ_API_KEY) {
    const url = `https://us1.locationiq.com/v1/reverse?key=${encodeURIComponent(
      process.env.LOCATIONIQ_API_KEY
    )}&lat=${lat}&lon=${lng}&format=json&addressdetails=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      return {
        lat,
        lng,
        city: addr.city || addr.town || addr.village || addr.municipality || addr.state_district || '',
        district: addr.state_district || addr.county || addr.city_district || '',
        state: addr.state || '',
        pinCode: addr.postcode || '',
        country: addr.country || '',
        source: 'locationiq-reverse',
      };
    }
  }

  // 2. OpenCage Reverse
  if (process.env.OPENCAGE_API_KEY) {
    const url = `https://api.opencagedata.com/geocode/v1/json?key=${encodeURIComponent(
      process.env.OPENCAGE_API_KEY
    )}&q=${lat}+${lng}&limit=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const top = data?.results?.[0];
      if (top?.components) {
        const c = top.components;
        return {
          lat,
          lng,
          city: c.city || c.town || c.village || c.state_district || '',
          district: c.state_district || c.county || '',
          state: c.state || '',
          pinCode: c.postcode || '',
          country: c.country || '',
          source: 'opencage-reverse',
        };
      }
    }
  }

  // 3. Google Maps Reverse Geocoding
  if (process.env.GOOGLE_MAPS_API_KEY) {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
      process.env.GOOGLE_MAPS_API_KEY
    )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      const top = data?.results?.[0];
      if (top?.address_components) {
        const comps = top.address_components;
        const pick = (t) => comps.find((c) => c.types.includes(t))?.long_name || '';
        return {
          lat,
          lng,
          city: pick('locality') || pick('administrative_area_level_3') || '',
          district: pick('administrative_area_level_2') || '',
          state: pick('administrative_area_level_1') || '',
          pinCode: pick('postal_code') || '',
          country: pick('country') || '',
          source: 'google-maps-reverse',
        };
      }
    }
  }

  return null;
}

export async function geocodeLocation({ city = '', state = '', pinCode = '', query = '' }) {
  const cleanQuery = [pinCode, city, state, query].filter(Boolean).join(', ').trim();
  if (!cleanQuery) return null;

  const cacheKey = `fwd:${cleanQuery.toLowerCase()}`;
  const cached = await readPersistentCache(cacheKey);
  if (cached) return cached;

  // Try deterministic city/state lookup first when no PIN override or as zero-latency path
  if (!pinCode) {
    const local = lookupLocalCoords(city || query, state);
    if (local) {
      await writePersistentCache(cacheKey, 'forward', local, 'local');
      return local;
    }
  }

  try {
    const searchStr = pinCode ? `${pinCode}, India` : `${cleanQuery}, India`;
    const prod = await queryProductionForwardProvider(searchStr, { city, state, pinCode });
    if (prod) {
      await writePersistentCache(cacheKey, 'forward', prod, prod.source);
      return prod;
    }
  } catch {
    // Fall back gracefully if external provider errors/times out
  }

  const fallback = lookupLocalCoords(city || query, state, pinCode);
  if (fallback) {
    await writePersistentCache(cacheKey, 'forward', fallback, fallback.source);
    return fallback;
  }
  return null;
}

export async function reverseGeocode(lat, lng) {
  const key = `rev:${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = await readPersistentCache(key);
  if (cached) return cached;

  try {
    const prod = await queryProductionReverseProvider(lat, lng);
    if (prod) {
      await writePersistentCache(key, 'reverse', prod, prod.source);
      return prod;
    }
  } catch {
    // Fall back safely if external provider fails
  }

  const nearestLocal = reverseLookupLocalNearest(lat, lng);
  if (nearestLocal) {
    await writePersistentCache(key, 'reverse', nearestLocal, nearestLocal.source);
    return nearestLocal;
  }

  return { lat, lng, city: '', district: '', state: '', pinCode: '', country: '', source: 'coordinates-only' };
}
