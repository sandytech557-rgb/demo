import mongoose from 'mongoose';

const organizerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    type: { type: String, enum: ['College', 'Company', 'Community'], default: 'Company' },
    website: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    country: { type: String, default: 'India' },
    verified: { type: Boolean, default: true },
    sourcePlatform: { type: String, default: 'manual' },
  },
  { timestamps: true, collection: 'Organizers' }
);

export const Organizer = mongoose.model('Organizer', organizerSchema);
