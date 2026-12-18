import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Hackathon } from './models/Hackathon.js';
import { syncAllSources } from './services/syncService.js';
import { migrateLegacyRegistrations } from './services/registrationService.js';

export async function ensureInitialData({ serverlessColdStart = false } = {}) {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hacksphere.in').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@HackSphere2026';

  const isPrimaryWorker = !process.env.CLUSTER_WORKER_INDEX || process.env.CLUSTER_WORKER_INDEX === '0';

  if (isPrimaryWorker) {
    const existingAdmin = await User.exists({ email: adminEmail });
    if (!existingAdmin) {
      try {
        const passwordHash = await bcrypt.hash(adminPassword, 10);
        await User.create({
          fullName: 'HackSphere Admin',
          email: adminEmail,
          passwordHash,
          role: 'admin',
          collegeName: 'HackSphere Verification Team',
          degree: 'B.Tech',
          branch: 'CSE',
          currentYear: 4,
          graduationYear: 2026,
          city: 'Bengaluru',
          state: 'Karnataka',
          skills: ['System Architecture', 'Verification', 'Full-Stack'],
          locationPreference: {
            city: 'Bengaluru',
            state: 'Karnataka',
            pinCode: '560001',
            lat: 12.9716,
            lng: 77.5946,
            radiusKm: 100,
            autoDetect: true,
          },
        });
        console.log(`[Seed] Admin account ready (${adminEmail})`);
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  if (isPrimaryWorker) {
    try {
      const mig = await migrateLegacyRegistrations();
      if (mig.scanned > 0) {
        console.log('[Migration] Corrected legacy registrations:', JSON.stringify(mig));
      }
    } catch (err) {
      console.warn('[Migration] Registration migration skipped:', err.message);
    }
  }

  const count = await Hackathon.estimatedDocumentCount();
  if (count === 0 && !serverlessColdStart && isPrimaryWorker) {
    console.log('[Seed] No hackathons in database yet. Syncing verified live hackathons...');
    const report = await syncAllSources();
    console.log(
      `[Seed] Initial live sync complete: created=${report.created}, updated=${report.updated}, sources=${JSON.stringify(
        report.sources
      )}`
    );
  } else if (!process.env.CLUSTER_WORKER_INDEX || process.env.CLUSTER_WORKER_INDEX === '0') {
    const missingGeo = await Hackathon.find({
      'location.lat': { $ne: null },
      'location.lng': { $ne: null },
      geoPoint: { $exists: false },
    }).limit(200);
    for (const h of missingGeo) {
      await h.save();
    }
    if (missingGeo.length > 0) {
      console.log(`[Seed] Backfilled GeoJSON 2dsphere points for ${missingGeo.length} hackathons`);
    }
  }
}
