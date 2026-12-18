import { Registration } from '../models/Registration.js';

export const REGISTRATION_STATES = Object.freeze({
  NOT_REGISTERED: 'not_registered',
  LINK_VISITED: 'link_visited',
  SELF_REPORTED: 'self_reported',
  VERIFIED: 'verified',
});

export const PROGRESS_STAGES = new Set(['none', 'registered', 'participating', 'submitted']);
export const ALLOWED_VERIFY_SOURCES = new Set(['organizer_api', 'organizer_webhook']);

export function hasAuthenticVerification(doc) {
  if (!doc) return false;
  return (
    ALLOWED_VERIFY_SOURCES.has(doc.verification?.source) &&
    Boolean(String(doc.verification?.referenceId || '').trim())
  );
}

/**
 * Maps any raw or legacy registration document into the canonical 4-state model.
 */
export function normalizeRegistrationDoc(doc) {
  if (!doc) return null;
  const rawStatus = doc.status || 'not_registered';

  if (rawStatus === 'verified') {
    if (hasAuthenticVerification(doc)) {
      return {
        ...doc,
        status: REGISTRATION_STATES.VERIFIED,
        progressStage: doc.progressStage && doc.progressStage !== 'none' ? doc.progressStage : 'registered',
      };
    }
    // Never expose unverified rows as verified
    return {
      ...doc,
      status: REGISTRATION_STATES.SELF_REPORTED,
      progressStage: doc.progressStage && doc.progressStage !== 'none' ? doc.progressStage : 'registered',
      verification: { source: 'none', referenceId: '', confirmedAt: null, provider: '' },
    };
  }

  if (rawStatus === 'self_reported') {
    return {
      ...doc,
      status: REGISTRATION_STATES.SELF_REPORTED,
      progressStage: PROGRESS_STAGES.has(doc.progressStage) && doc.progressStage !== 'none'
        ? doc.progressStage
        : 'registered',
    };
  }

  if (rawStatus === 'link_visited' || rawStatus === 'clicked_official' || rawStatus === 'registered') {
    const hasManualMeta =
      rawStatus === 'registered' &&
      (Boolean(String(doc.teamName || '').trim()) || Boolean(String(doc.notes || '').trim()));
    if (hasManualMeta) {
      return {
        ...doc,
        status: REGISTRATION_STATES.SELF_REPORTED,
        progressStage: 'registered',
        legacyStatus: doc.legacyStatus || rawStatus,
      };
    }
    return {
      ...doc,
      status: REGISTRATION_STATES.LINK_VISITED,
      progressStage: 'none',
      legacyStatus: doc.legacyStatus || (rawStatus !== 'link_visited' ? rawStatus : ''),
      needsReview: Boolean(doc.needsReview || rawStatus === 'registered'),
    };
  }

  if (rawStatus === 'participating' || rawStatus === 'submitted') {
    return {
      ...doc,
      status: REGISTRATION_STATES.SELF_REPORTED,
      progressStage: rawStatus,
      legacyStatus: doc.legacyStatus || rawStatus,
    };
  }

  return {
    ...doc,
    status: REGISTRATION_STATES.NOT_REGISTERED,
    progressStage: 'none',
  };
}

/**
 * Idempotently migrates legacy auto-created registration records without deleting any data:
 * - 'clicked_official' -> 'link_visited'
 * - 'registered' (auto-created without proof or manual team/notes) -> 'link_visited' with needsReview: true
 * - 'registered' with manual teamName/notes -> 'self_reported' (progressStage: 'registered')
 * - 'participating' / 'submitted' -> 'self_reported' preserving progressStage
 * - Preserves genuinely verified organizer records intact
 */
export async function migrateLegacyRegistrations() {
  const legacyStatuses = ['clicked_official', 'registered', 'participating', 'submitted'];
  const legacyDocs = await Registration.collection
    .find({ status: { $in: legacyStatuses } })
    .toArray();

  if (legacyDocs.length === 0) {
    return { scanned: 0, correctedAutoRegistered: 0, convertedVisits: 0, preservedSelfReported: 0 };
  }

  let correctedAutoRegistered = 0;
  let convertedVisits = 0;
  let preservedSelfReported = 0;
  const ops = [];

  for (const doc of legacyDocs) {
    const raw = doc.status;
    if (hasAuthenticVerification(doc)) {
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              status: REGISTRATION_STATES.VERIFIED,
              progressStage: PROGRESS_STAGES.has(raw) ? raw : 'registered',
              needsReview: false,
              legacyStatus: doc.legacyStatus || raw,
            },
          },
        },
      });
      continue;
    }

    if (raw === 'clicked_official') {
      convertedVisits++;
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              status: REGISTRATION_STATES.LINK_VISITED,
              progressStage: 'none',
              visitedAt: doc.visitedAt || doc.registeredAt || doc.createdAt || new Date(),
              lastVisitedAt: doc.lastVisitedAt || doc.registeredAt || doc.createdAt || new Date(),
              visitCount: Math.max(doc.visitCount || 0, 1),
              registeredAt: null,
              legacyStatus: 'clicked_official',
              needsReview: false,
              verification: { source: 'none', referenceId: '', confirmedAt: null, provider: '' },
            },
          },
        },
      });
      continue;
    }

    const hasManualInput = Boolean(String(doc.teamName || '').trim()) || Boolean(String(doc.notes || '').trim());

    if (raw === 'participating' || raw === 'submitted' || (raw === 'registered' && hasManualInput)) {
      preservedSelfReported++;
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              status: REGISTRATION_STATES.SELF_REPORTED,
              progressStage: raw,
              selfReportedAt: doc.selfReportedAt || doc.updatedAt || doc.registeredAt || doc.createdAt || new Date(),
              registeredAt: doc.registeredAt || doc.createdAt || new Date(),
              legacyStatus: doc.legacyStatus || raw,
              needsReview: false,
              verification: { source: 'none', referenceId: '', confirmedAt: null, provider: '' },
            },
          },
        },
      });
      continue;
    }

    // Legacy 'registered' with no organizer proof and no manual team/notes was falsely created on click
    correctedAutoRegistered++;
    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: {
          $set: {
            status: REGISTRATION_STATES.LINK_VISITED,
            progressStage: 'none',
            visitedAt: doc.visitedAt || doc.registeredAt || doc.createdAt || new Date(),
            lastVisitedAt: doc.lastVisitedAt || doc.registeredAt || doc.createdAt || new Date(),
            visitCount: Math.max(doc.visitCount || 0, 1),
            registeredAt: null,
            legacyStatus: 'registered',
            needsReview: true,
            verification: { source: 'none', referenceId: '', confirmedAt: null, provider: '' },
          },
        },
      },
    });
  }

  if (ops.length > 0) {
    await Registration.collection.bulkWrite(ops, { ordered: false });
  }

  return {
    scanned: legacyDocs.length,
    correctedAutoRegistered,
    convertedVisits,
    preservedSelfReported,
  };
}
