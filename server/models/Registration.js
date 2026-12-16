import mongoose from 'mongoose';

const registrationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hackathonId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hackathon', required: true },
    status: {
      type: String,
      enum: ['clicked_official', 'registered', 'participating', 'submitted'],
      default: 'registered',
    },
    teamName: { type: String, default: '' },
    notes: { type: String, default: '' },
    registeredAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'Registrations' }
);

registrationSchema.index({ userId: 1, hackathonId: 1 }, { unique: true });
registrationSchema.index({ hackathonId: 1, registeredAt: -1 });

export const Registration = mongoose.model('Registration', registrationSchema);
