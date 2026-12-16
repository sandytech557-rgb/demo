import mongoose from 'mongoose';

const geocodeCacheSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: ['forward', 'reverse'], required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    provider: { type: String, default: 'local', trim: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'GeocodeCaches' }
);

geocodeCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const GeocodeCache = mongoose.model('GeocodeCache', geocodeCacheSchema);
