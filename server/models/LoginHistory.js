import mongoose from 'mongoose';

const loginHistorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    provider: { type: String, enum: ['local', 'google'], required: true },
    googleId: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    loggedInAt: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false, collection: 'login_history' }
);

loginHistorySchema.index({ userId: 1, loggedInAt: -1 });

export const LoginHistory = mongoose.model('LoginHistory', loginHistorySchema);
