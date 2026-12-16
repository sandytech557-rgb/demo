// Production-ready college search using curated verified Indian engineering institutes
// + optional commercial LocationIQ autocomplete (when LOCATIONIQ_API_KEY is configured).
// Does NOT depend on public Nominatim for autocomplete.

const VERIFIED_COLLEGES = [
  { collegeName: 'Indian Institute of Technology (IIT) Delhi', city: 'New Delhi', state: 'Delhi', pinCode: '110016', universityName: 'IIT Delhi', website: 'https://home.iitd.ac.in', lat: 28.5450, lng: 77.1926 },
  { collegeName: 'Indian Institute of Technology (IIT) Bombay', city: 'Mumbai', state: 'Maharashtra', pinCode: '400076', universityName: 'IIT Bombay', website: 'https://www.iitb.ac.in', lat: 19.1334, lng: 72.9133 },
  { collegeName: 'Indian Institute of Technology (IIT) Madras', city: 'Chennai', state: 'Tamil Nadu', pinCode: '600036', universityName: 'IIT Madras', website: 'https://www.iitm.ac.in', lat: 12.9915, lng: 80.2337 },
  { collegeName: 'Indian Institute of Technology (IIT) Kanpur', city: 'Kanpur', state: 'Uttar Pradesh', pinCode: '208016', universityName: 'IIT Kanpur', website: 'https://www.iitk.ac.in', lat: 26.5123, lng: 80.2329 },
  { collegeName: 'Indian Institute of Technology (IIT) Kharagpur', city: 'Kharagpur', state: 'West Bengal', pinCode: '721302', universityName: 'IIT Kharagpur', website: 'https://www.iitkgp.ac.in', lat: 22.3149, lng: 87.3105 },
  { collegeName: 'Indian Institute of Technology (IIT) Roorkee', city: 'Roorkee', state: 'Uttarakhand', pinCode: '247667', universityName: 'IIT Roorkee', website: 'https://www.iitr.ac.in', lat: 29.8649, lng: 77.8965 },
  { collegeName: 'Indian Institute of Technology (IIT) Guwahati', city: 'Guwahati', state: 'Assam', pinCode: '781039', universityName: 'IIT Guwahati', website: 'https://www.iitg.ac.in', lat: 26.1879, lng: 91.6916 },
  { collegeName: 'Indian Institute of Technology (IIT) Hyderabad', city: 'Sangareddy', state: 'Telangana', pinCode: '502285', universityName: 'IIT Hyderabad', website: 'https://www.iith.ac.in', lat: 17.5947, lng: 78.1230 },
  { collegeName: 'Indian Institute of Technology (IIT) BHU Varanasi', city: 'Varanasi', state: 'Uttar Pradesh', pinCode: '221005', universityName: 'IIT BHU', website: 'https://www.iitbhu.ac.in', lat: 25.2623, lng: 82.9894 },
  { collegeName: 'Indian Institute of Technology (IIT) Indore', city: 'Indore', state: 'Madhya Pradesh', pinCode: '453552', universityName: 'IIT Indore', website: 'https://www.iiti.ac.in', lat: 22.5204, lng: 75.9207 },
  { collegeName: 'National Institute of Technology (NIT) Trichy', city: 'Tiruchirappalli', state: 'Tamil Nadu', pinCode: '620015', universityName: 'NIT Tiruchirappalli', website: 'https://www.nitt.edu', lat: 10.7589, lng: 78.8132 },
  { collegeName: 'National Institute of Technology (NIT) Surathkal', city: 'Mangaluru', state: 'Karnataka', pinCode: '575025', universityName: 'NITK Surathkal', website: 'https://www.nitk.ac.in', lat: 13.0108, lng: 74.7943 },
  { collegeName: 'National Institute of Technology (NIT) Warangal', city: 'Warangal', state: 'Telangana', pinCode: '506004', universityName: 'NIT Warangal', website: 'https://www.nitw.ac.in', lat: 17.9835, lng: 79.5308 },
  { collegeName: 'National Institute of Technology (NIT) Rourkela', city: 'Rourkela', state: 'Odisha', pinCode: '769008', universityName: 'NIT Rourkela', website: 'https://www.nitrkl.ac.in', lat: 22.2530, lng: 84.9009 },
  { collegeName: 'National Institute of Technology (NIT) Calicut', city: 'Kozhikode', state: 'Kerala', pinCode: '673601', universityName: 'NIT Calicut', website: 'https://www.nitc.ac.in', lat: 11.3216, lng: 75.9336 },
  { collegeName: 'National Institute of Technology (NIT) Delhi', city: 'New Delhi', state: 'Delhi', pinCode: '110036', universityName: 'NIT Delhi', website: 'https://nitdelhi.ac.in', lat: 28.8165, lng: 77.1328 },
  { collegeName: 'National Institute of Technology (NIT) Kurukshetra', city: 'Kurukshetra', state: 'Haryana', pinCode: '136119', universityName: 'NIT Kurukshetra', website: 'https://nitkkr.ac.in', lat: 29.9482, lng: 76.8173 },
  { collegeName: 'National Institute of Technology (NIT) Durgapur', city: 'Durgapur', state: 'West Bengal', pinCode: '713209', universityName: 'NIT Durgapur', website: 'https://nitdgp.ac.in', lat: 23.5477, lng: 87.2931 },
  { collegeName: 'National Institute of Technology (NIT) Silchar', city: 'Silchar', state: 'Assam', pinCode: '788010', universityName: 'NIT Silchar', website: 'https://www.nits.ac.in', lat: 24.7577, lng: 92.7923 },
  { collegeName: 'National Institute of Technology (NIT) Patna', city: 'Patna', state: 'Bihar', pinCode: '800005', universityName: 'NIT Patna', website: 'https://www.nitp.ac.in', lat: 25.6207, lng: 85.1720 },
  { collegeName: 'Motilal Nehru National Institute of Technology (MNNIT) Allahabad', city: 'Prayagraj', state: 'Uttar Pradesh', pinCode: '211004', universityName: 'MNNIT Allahabad', website: 'http://www.mnnit.ac.in', lat: 25.4920, lng: 81.8639 },
  { collegeName: 'Malaviya National Institute of Technology (MNIT) Jaipur', city: 'Jaipur', state: 'Rajasthan', pinCode: '302017', universityName: 'MNIT Jaipur', website: 'https://mnit.ac.in', lat: 26.8639, lng: 75.8106 },
  { collegeName: 'Maulana Azad National Institute of Technology (MANIT) Bhopal', city: 'Bhopal', state: 'Madhya Pradesh', pinCode: '462003', universityName: 'MANIT Bhopal', website: 'https://www.manit.ac.in', lat: 23.2167, lng: 77.4085 },
  { collegeName: 'Sardar Vallabhbhai National Institute of Technology (SVNIT) Surat', city: 'Surat', state: 'Gujarat', pinCode: '395007', universityName: 'SVNIT Surat', website: 'https://www.svnit.ac.in', lat: 21.1663, lng: 72.7833 },
  { collegeName: 'Dr B R Ambedkar National Institute of Technology (NIT) Jalandhar', city: 'Jalandhar', state: 'Punjab', pinCode: '144008', universityName: 'NIT Jalandhar', website: 'https://www.nitj.ac.in', lat: 31.3959, lng: 75.5358 },
  { collegeName: 'National Institute of Technology (NIT) Raipur', city: 'Raipur', state: 'Chhattisgarh', pinCode: '492010', universityName: 'NIT Raipur', website: 'http://www.nitrr.ac.in', lat: 21.2497, lng: 81.6050 },
  { collegeName: 'National Institute of Technology (NIT) Jamshedpur', city: 'Jamshedpur', state: 'Jharkhand', pinCode: '831014', universityName: 'NIT Jamshedpur', website: 'https://www.nitjsr.ac.in', lat: 22.7770, lng: 86.1441 },
  { collegeName: 'National Institute of Technology (NIT) Hamirpur', city: 'Hamirpur', state: 'Himachal Pradesh', pinCode: '177005', universityName: 'NIT Hamirpur', website: 'https://nith.ac.in', lat: 31.7084, lng: 76.5273 },
  { collegeName: 'International Institute of Information Technology (IIIT) Hyderabad', city: 'Hyderabad', state: 'Telangana', pinCode: '500032', universityName: 'IIIT Hyderabad', website: 'https://www.iiit.ac.in', lat: 17.4455, lng: 78.3489 },
  { collegeName: 'International Institute of Information Technology (IIIT) Bangalore', city: 'Bengaluru', state: 'Karnataka', pinCode: '560100', universityName: 'IIIT Bangalore', website: 'https://www.iiitb.ac.in', lat: 12.8449, lng: 77.6632 },
  { collegeName: 'Indraprastha Institute of Information Technology (IIIT) Delhi', city: 'New Delhi', state: 'Delhi', pinCode: '110020', universityName: 'IIIT Delhi', website: 'https://www.iiitd.ac.in', lat: 28.5460, lng: 77.2732 },
  { collegeName: 'Indian Institute of Information Technology (IIIT) Allahabad', city: 'Prayagraj', state: 'Uttar Pradesh', pinCode: '211015', universityName: 'IIIT Allahabad', website: 'https://www.iiita.ac.in', lat: 25.4295, lng: 81.7714 },
  { collegeName: 'Indian Institute of Information Technology (IIIT) Lucknow', city: 'Lucknow', state: 'Uttar Pradesh', pinCode: '226002', universityName: 'IIIT Lucknow', website: 'https://iiitl.ac.in', lat: 26.8007, lng: 81.0241 },
  { collegeName: 'Delhi Technological University (DTU)', city: 'New Delhi', state: 'Delhi', pinCode: '110042', universityName: 'Delhi Technological University', website: 'https://dtu.ac.in', lat: 28.7499, lng: 77.1175 },
  { collegeName: 'Netaji Subhas University of Technology (NSUT)', city: 'New Delhi', state: 'Delhi', pinCode: '110078', universityName: 'NSUT Delhi', website: 'http://nsut.ac.in', lat: 28.6100, lng: 77.0379 },
  { collegeName: 'Birla Institute of Technology and Science (BITS) Pilani', city: 'Pilani', state: 'Rajasthan', pinCode: '333031', universityName: 'BITS Pilani', website: 'https://www.bits-pilani.ac.in', lat: 28.3639, lng: 75.5870 },
  { collegeName: 'Vellore Institute of Technology (VIT) Vellore', city: 'Vellore', state: 'Tamil Nadu', pinCode: '632014', universityName: 'VIT University', website: 'https://vit.ac.in', lat: 12.9692, lng: 79.1559 },
  { collegeName: 'SRM Institute of Science and Technology', city: 'Chennai', state: 'Tamil Nadu', pinCode: '603203', universityName: 'SRMIST', website: 'https://www.srmist.edu.in', lat: 12.8230, lng: 80.0444 },
  { collegeName: 'Manipal Institute of Technology (MIT) Manipal', city: 'Manipal', state: 'Karnataka', pinCode: '576104', universityName: 'MAHE Manipal', website: 'https://manipal.edu/mit.html', lat: 13.3525, lng: 74.7928 },
  { collegeName: 'R.V. College of Engineering (RVCE)', city: 'Bengaluru', state: 'Karnataka', pinCode: '560059', universityName: 'VTU Belagavi', website: 'https://www.rvce.edu.in', lat: 12.9237, lng: 77.4987 },
  { collegeName: 'PES University', city: 'Bengaluru', state: 'Karnataka', pinCode: '560085', universityName: 'PES University', website: 'https://pes.edu', lat: 12.9345, lng: 77.5345 },
  { collegeName: 'BMS College of Engineering', city: 'Bengaluru', state: 'Karnataka', pinCode: '560019', universityName: 'VTU Belagavi', website: 'https://www.bmsce.ac.in', lat: 12.9410, lng: 77.5655 },
  { collegeName: 'MS Ramaiah Institute of Technology (MSRIT)', city: 'Bengaluru', state: 'Karnataka', pinCode: '560054', universityName: 'VTU Belagavi', website: 'https://www.msrit.edu', lat: 13.0306, lng: 77.5649 },
  { collegeName: 'COEP Technological University', city: 'Pune', state: 'Maharashtra', pinCode: '411005', universityName: 'COEP Tech', website: 'https://www.coeptech.ac.in', lat: 18.5293, lng: 73.8565 },
  { collegeName: 'Pune Institute of Computer Technology (PICT)', city: 'Pune', state: 'Maharashtra', pinCode: '411043', universityName: 'SPPU Pune', website: 'https://pict.edu', lat: 18.4575, lng: 73.8508 },
  { collegeName: 'Veermata Jijabai Technological Institute (VJTI)', city: 'Mumbai', state: 'Maharashtra', pinCode: '400019', universityName: 'University of Mumbai', website: 'https://vjti.ac.in', lat: 19.0222, lng: 72.8561 },
  { collegeName: 'Sardar Patel Institute of Technology (SPIT)', city: 'Mumbai', state: 'Maharashtra', pinCode: '400058', universityName: 'University of Mumbai', website: 'https://www.spit.ac.in', lat: 19.1232, lng: 72.8361 },
  { collegeName: 'Jadavpur University', city: 'Kolkata', state: 'West Bengal', pinCode: '700032', universityName: 'Jadavpur University', website: 'https://jadavpuruniversity.in', lat: 22.4989, lng: 88.3714 },
  { collegeName: 'Anna University (CEG Campus)', city: 'Chennai', state: 'Tamil Nadu', pinCode: '600025', universityName: 'Anna University', website: 'https://www.annauniv.edu', lat: 13.0109, lng: 80.2354 },
  { collegeName: 'Thapar Institute of Engineering and Technology', city: 'Patiala', state: 'Punjab', pinCode: '147004', universityName: 'Thapar University', website: 'https://www.thapar.edu', lat: 30.3564, lng: 76.3647 },
  { collegeName: 'Punjab Engineering College (PEC)', city: 'Chandigarh', state: 'Chandigarh', pinCode: '160012', universityName: 'PEC Chandigarh', website: 'https://pec.ac.in', lat: 30.7673, lng: 76.7870 },
  { collegeName: 'Dhirubhai Ambani Institute of Information and Communication Technology (DAIICT)', city: 'Gandhinagar', state: 'Gujarat', pinCode: '382007', universityName: 'DAIICT', website: 'https://www.daiict.ac.in', lat: 23.1885, lng: 72.6289 },
  { collegeName: 'Kalinga Institute of Industrial Technology (KIIT)', city: 'Bhubaneswar', state: 'Odisha', pinCode: '751024', universityName: 'KIIT University', website: 'https://kiit.ac.in', lat: 20.3555, lng: 85.8189 },
  { collegeName: 'Chandigarh University', city: 'Mohali', state: 'Punjab', pinCode: '140413', universityName: 'Chandigarh University', website: 'https://www.cuchd.in', lat: 30.7690, lng: 76.5759 },
  { collegeName: 'Amity University Noida', city: 'Noida', state: 'Uttar Pradesh', pinCode: '201313', universityName: 'Amity University', website: 'https://www.amity.edu', lat: 28.5444, lng: 77.3330 },
  { collegeName: 'Lovely Professional University (LPU)', city: 'Jalandhar', state: 'Punjab', pinCode: '144411', universityName: 'LPU', website: 'https://www.lpu.in', lat: 31.2554, lng: 75.7049 },
];

const autocompleteCache = new Map();

export async function searchColleges(rawQuery = '') {
  const q = String(rawQuery || '').trim();
  if (!q) return VERIFIED_COLLEGES.slice(0, 8);

  const lower = q.toLowerCase();
  const tokens = lower.split(/\s+/).filter(Boolean);

  const localMatches = VERIFIED_COLLEGES.filter((c) => {
    const haystack = `${c.collegeName} ${c.city} ${c.state} ${c.pinCode}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  }).map((c) => ({ ...c, source: 'curated-verified' }));

  // Only augment with commercial LocationIQ Autocomplete if LOCATIONIQ_API_KEY is configured
  if (localMatches.length >= 6 || q.length < 3 || !process.env.LOCATIONIQ_API_KEY) {
    return localMatches.slice(0, 10);
  }

  let remoteMatches = autocompleteCache.get(lower);
  if (!remoteMatches) {
    remoteMatches = [];
    try {
      const url = `https://api.locationiq.com/v1/autocomplete?key=${encodeURIComponent(
        process.env.LOCATIONIQ_API_KEY
      )}&q=${encodeURIComponent(q)}&countrycodes=in&limit=6`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) {
          for (const row of rows) {
            const addr = row.address || {};
            const name = row.display_place || addr.university || addr.college || '';
            if (!name) continue;
            remoteMatches.push({
              collegeName: name,
              city: addr.city || addr.town || addr.village || addr.state_district || '',
              state: addr.state || '',
              pinCode: /^\d{6}$/.test(addr.postcode || '') ? addr.postcode : '',
              universityName: '',
              website: '',
              lat: Number.parseFloat(row.lat),
              lng: Number.parseFloat(row.lon),
              source: 'locationiq',
            });
          }
        }
      }
    } catch {
      // Fallback cleanly to curated results
    }
    if (autocompleteCache.size > 400) autocompleteCache.clear();
    autocompleteCache.set(lower, remoteMatches);
  }

  const seen = new Set(localMatches.map((m) => m.collegeName.toLowerCase()));
  const combined = [...localMatches];
  for (const m of remoteMatches) {
    const key = m.collegeName.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(m);
    }
  }
  return combined.slice(0, 10);
}
