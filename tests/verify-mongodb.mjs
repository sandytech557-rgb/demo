import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));
const dotenv = serverRequire('dotenv');
dotenv.config({ path: path.join(serverDir, '.env') });
const mongoose = serverRequire('mongoose');

const { connectDB, disconnectDB, isTransientMongoError, withDbRetry } = await import(path.join(serverDir, 'db.js'));
const { markExpiredHackathons } = await import(path.join(serverDir, 'services/syncService.js'));
const { User } = await import(path.join(serverDir, 'models/User.js'));
const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));
const { SavedHackathon } = await import(path.join(serverDir, 'models/SavedHackathon.js'));
const { Registration } = await import(path.join(serverDir, 'models/Registration.js'));
const { Organizer } = await import(path.join(serverDir, 'models/Organizer.js'));

const report = {
  atlasCheck: { attempted: true, connected: false, error: null },
  localDbCheck: { connected: false, collections: [], indexes: {}, duplicateIndexIssues: [], queryExplains: {}, paginationCheck: null },
  resilienceCheck: { transientClassifier: false, retryRecovered: false, expireSweepAfterDisconnect: false },
  frontendSecretScan: { clean: true, matches: [] },
};

async function main() {
// 1. Test real Atlas connection configured in server/.env
try {
  await connectDB();
  report.atlasCheck.connected = true;
  await disconnectDB();
} catch (err) {
  report.atlasCheck.connected = false;
  report.atlasCheck.error = err.message;
}

// 2. Connect using local fallback (existing primary data) to verify collections, indexes, explain plans, pagination & pooling
process.env.MONGODB_URI = '';
process.env.MONGO_URI = '';
process.env.ALLOW_LOCAL_FALLBACK = 'true';

await connectDB();

try {
  // Ensure schemas' indexes are synced
  await Promise.all([
    User.syncIndexes(),
    Hackathon.syncIndexes(),
    SavedHackathon.syncIndexes(),
    Registration.syncIndexes(),
    Organizer.syncIndexes(),
  ]);

  const cols = await mongoose.connection.db.listCollections().toArray();
  const colNames = cols.map((c) => c.name).sort();
  report.localDbCheck.connected = mongoose.connection.readyState === 1;
  report.localDbCheck.collections = colNames;

  const requiredCols = ['Users', 'Hackathons', 'SavedHackathons', 'Registrations', 'Organizers'];
  for (const reqCol of requiredCols) {
    if (!colNames.includes(reqCol)) {
      throw new Error(`Missing required collection: ${reqCol}`);
    }
  }

  // Inspect indexes for duplicates
  const models = {
    Users: User,
    Hackathons: Hackathon,
    SavedHackathons: SavedHackathon,
    Registrations: Registration,
    Organizers: Organizer,
  };

  for (const [name, model] of Object.entries(models)) {
    const idxs = await model.collection.indexes();
    report.localDbCheck.indexes[name] = idxs.map((i) => ({ name: i.name, key: i.key, unique: Boolean(i.unique), sparse: Boolean(i.sparse) }));

    // Check for exact or prefix-redundant single-field indexes
    for (let i = 0; i < idxs.length; i++) {
      const aKeys = Object.entries(idxs[i].key);
      if (aKeys.length !== 1 || idxs[i].unique || aKeys[0][0] === '_id' || aKeys[0][1] === 'text' || aKeys[0][1] === '2dsphere') {
        continue;
      }
      for (let j = 0; j < idxs.length; j++) {
        if (i === j) continue;
        const bKeys = Object.entries(idxs[j].key);
        if (bKeys.length > 1 && bKeys[0][0] === aKeys[0][0] && bKeys[0][1] === aKeys[0][1]) {
          report.localDbCheck.duplicateIndexIssues.push(`${name}: ${idxs[i].name} is prefix-covered by ${idxs[j].name}`);
        }
      }
    }
  }

  // Explain plans on frequent queries
  const featExplain = await Hackathon.find({ verified: true, isArchived: false })
    .sort({ prizePoolAmount: -1, registrationDeadline: 1 })
    .limit(12)
    .explain('executionStats');
  const dlExplain = await Hackathon.find({ verified: true, isArchived: false })
    .sort({ registrationDeadline: 1, prizePoolAmount: -1 })
    .limit(20)
    .explain('executionStats');
  const expireExplain = await Hackathon.find({ isArchived: false, registrationDeadline: { $lt: new Date() } }).explain('executionStats');

  report.localDbCheck.queryExplains = {
    featuredStage: featExplain.queryPlanner?.winningPlan?.stage || featExplain.queryPlanner?.winningPlan?.inputStage?.stage,
    featuredDocsExamined: featExplain.executionStats?.totalDocsExamined,
    featuredReturned: featExplain.executionStats?.nReturned,
    deadlineStage: dlExplain.queryPlanner?.winningPlan?.stage || dlExplain.queryPlanner?.winningPlan?.inputStage?.stage,
    deadlineDocsExamined: dlExplain.executionStats?.totalDocsExamined,
    expireStage: expireExplain.queryPlanner?.winningPlan?.stage || expireExplain.queryPlanner?.winningPlan?.inputStage?.stage,
    expireDocsExamined: expireExplain.executionStats?.totalDocsExamined,
  };

  // Pagination check (20 per page, zero overlap)
  const [p1, p2] = await Promise.all([
    Hackathon.find({ verified: true, isArchived: false }).sort({ prizePoolAmount: -1, _id: 1 }).skip(0).limit(20).select('_id').lean(),
    Hackathon.find({ verified: true, isArchived: false }).sort({ prizePoolAmount: -1, _id: 1 }).skip(20).limit(20).select('_id').lean(),
  ]);
  const s1 = new Set(p1.map((d) => String(d._id)));
  const overlap = p2.filter((d) => s1.has(String(d._id))).length;
  report.localDbCheck.paginationCheck = { page1Count: p1.length, page2Count: p2.length, overlapCount: overlap };

  // Resilience check: transient pool-cleared classifier, retry recovery, and ExpireSweep reconnect
  const simPoolErr = Object.assign(
    new Error('Connection pool for ac-cbpkfhv-shard-00-02.mwr76ae.mongodb.net:27017 was cleared because another operation failed with: "connection <monitor> to 34.93.84.235:27017 timed out"'),
    { name: 'MongoPoolClearedError' }
  );
  const nonTransientErr = new Error('ValidationError: duplicate field');
  report.resilienceCheck.transientClassifier =
    isTransientMongoError(simPoolErr) === true && isTransientMongoError(nonTransientErr) === false;

  let attempts = 0;
  const retriedVal = await withDbRetry(
    async () => {
      attempts += 1;
      if (attempts === 1) throw simPoolErr;
      return 'ok';
    },
    { retries: 2, delayMs: 25 }
  );
  report.resilienceCheck.retryRecovered = retriedVal === 'ok' && attempts === 2;

  await mongoose.disconnect();
  await markExpiredHackathons();
  report.resilienceCheck.expireSweepAfterDisconnect = mongoose.connection.readyState === 1;
  if (!report.resilienceCheck.transientClassifier || !report.resilienceCheck.retryRecovered || !report.resilienceCheck.expireSweepAfterDisconnect) {
    throw new Error(`Resilience verification failed: ${JSON.stringify(report.resilienceCheck)}`);
  }
} finally {
  await disconnectDB();
}

// 3. Scan frontend source and dist for any exposed MongoDB credentials or JWT secrets
const forbiddenPatterns = ['sandytech557', 'mongodb+srv://', 'MONGODB_URI', 'JWT_SECRET', 'Admin@HackSphere2026'];
function scanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(full);
    } else if (/\.(js|jsx|ts|tsx|html|css)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      for (const pat of forbiddenPatterns) {
        if (content.includes(pat)) {
          report.frontendSecretScan.clean = false;
          report.frontendSecretScan.matches.push({ file: path.relative(rootDir, full), pattern: pat });
        }
      }
    }
  }
}
scanDir(path.join(rootDir, 'client', 'src'));
scanDir(path.join(rootDir, 'client', 'dist'));

console.log(JSON.stringify(report, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
