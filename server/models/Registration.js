import mongoose from 'mongoose';

const registrationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hackathonId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hackathon', required: true },
    status: {
      type: String,
      enum: ['not_registered', 'link_visited', 'self_reported', 'verified'],
      default: 'link_visited',
    },
    progressStage: {
      type: String,
      enum: ['none', 'registered', 'participating', 'submitted'],
      default: 'none',
    },
    verification: {
      source: {
        type: String,
        enum: ['none', 'organizer_api', 'organizer_webhook'],
        default: 'none',
      },
      referenceId: { type: String, default: '', trim: true, maxlength: 160 },
      confirmedAt: { type: Date, default: null },
      provider: { type: String, default: '', trim: true, maxlength: 80 },
    },
    visitedAt: { type: Date, default: null },
    lastVisitedAt: { type: Date, default: null },
    visitCount: { type: Number, default: 0, min: 0 },
    selfReportedAt: { type: Date, default: null },
    teamName: { type: String, default: '', trim: true, maxlength: 100 },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    registeredAt: { type: Date, default: null },
    legacyStatus: { type: String, default: '' },
    needsReview: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Registrations' }
);

// Prevent verified status unless authentic organizer confirmation proof is attached
registrationSchema.pre('save', function (next) {
  if (this.status === 'verified') {
    const validSource = ['organizer_api', 'organizer_webhook'].includes(this.verification?.source);
    const hasRef = Boolean(String(this.verification?.referenceId || '').trim());
    if (!validSource || !hasRef) {
      return next(
        new Error('Verified registration status requires authentic organizer confirmation or authorized API integration.')
      );
    }
  }
  next();
});

registrationSchema.index({ userId: 1, hackathonId: 1 }, { unique: true });
registrationSchema.index({ hackathonId: 1, registeredAt: -1 });
registrationSchema.index({ userId: 1, status: 1 });

export const Registration = mongoose.model('Registration', registrationSchema);
