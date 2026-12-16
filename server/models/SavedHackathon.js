import mongoose from 'mongoose';

const savedHackathonSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hackathonId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hackathon', required: true },
    notes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'SavedHackathons' }
);

savedHackathonSchema.index({ userId: 1, hackathonId: 1 }, { unique: true });
savedHackathonSchema.index({ userId: 1, createdAt: -1 });

export const SavedHackathon = mongoose.model('SavedHackathon', savedHackathonSchema);
