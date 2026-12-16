import mongoose from 'mongoose';

const scheduleItemSchema = new mongoose.Schema(
  {
    phase: { type: String, required: true },
    date: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false }
);

const faqItemSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
  },
  { _id: false }
);

const hackathonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, required: true },
    problemStatement: { type: String, default: '' },
    theme: { type: String, default: 'Open Innovation' },

    organizerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organizer', default: null },
    organizerName: { type: String, required: true, trim: true },
    organizerType: { type: String, enum: ['College', 'Company', 'Community'], default: 'Company' },
    organizerLogo: { type: String, default: '' },

    sourcePlatform: {
      type: String,
      enum: ['unstop', 'devfolio', 'devpost', 'hackerearth', 'mlh', 'manual'],
      default: 'manual',
    },
    externalId: { type: String, index: true, sparse: true },
    sourceUrl: { type: String, required: true },
    officialRegistrationUrl: { type: String, required: true },
    officialWebsiteUrl: { type: String, default: '' },
    lastVerifiedAt: { type: Date, default: Date.now },

    verified: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },

    prizePoolAmount: { type: Number, default: 0 }, // INR numeric value for sorting/averages
    prizeCurrency: { type: String, default: 'INR' },
    prizeOriginalAmount: { type: Number, default: null },
    prizePoolDisplay: { type: String, default: 'Refer to official page' },
    prizeBreakdown: {
      first: { type: String, default: '' },
      second: { type: String, default: '' },
      third: { type: String, default: '' },
      otherPrizes: [{ type: String }],
    },

    registrationStartDate: { type: Date, default: null },
    registrationDeadline: { type: Date, default: null },
    eventStartDate: { type: Date, default: null },
    eventEndDate: { type: Date, default: null },

    mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'online' },
    location: {
      venue: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      country: { type: String, default: 'India' },
      pinCode: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },

    eligibleBranches: [{ type: String }],
    eligibilityText: { type: String, default: '' },
    skills: [{ type: String }],
    domains: [{ type: String }],

    participationType: {
      type: String,
      enum: ['Individual', 'Team', 'Individual or Team'],
      default: 'Team',
    },
    teamMin: { type: Number, default: 1 },
    teamMax: { type: Number, default: 4 },

    difficulty: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Advanced'],
      default: 'Intermediate',
    },
    level: {
      type: String,
      enum: ['College', 'National', 'International'],
      default: 'National',
    },

    availableSeats: { type: Number, default: null },
    registrationsCount: { type: Number, default: null },

    schedule: [scheduleItemSchema],
    faqs: [faqItemSchema],
    rules: [{ type: String }],

    coverImage: { type: String, default: '' },
    geoPoint: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number], // [lng, lat]
      },
    },
    status: {
      type: String,
      enum: ['open', 'upcoming', 'closing_soon', 'expired'],
      default: 'open',
    },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Hackathons' }
);

// Keep GeoJSON Point synced whenever location.lat and location.lng are present
hackathonSchema.pre('save', function (next) {
  const lat = this.location?.lat;
  const lng = this.location?.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    this.geoPoint = { type: 'Point', coordinates: [lng, lat] };
  } else {
    this.geoPoint = undefined;
  }
  next();
});

// High-concurrency query indexes (non-redundant compound & sparse indexes)
hackathonSchema.index({ isArchived: 1, registrationDeadline: 1 });
hackathonSchema.index({ verified: 1, isArchived: 1, prizePoolAmount: -1, registrationDeadline: 1 });
hackathonSchema.index({ verified: 1, isArchived: 1, registrationDeadline: 1, prizePoolAmount: -1 });
hackathonSchema.index({ verified: 1, isArchived: 1, eventStartDate: 1 });
hackathonSchema.index({ verified: 1, isArchived: 1, mode: 1, 'location.city': 1, 'location.state': 1 });
hackathonSchema.index({ verified: 1, isArchived: 1, featured: 1, prizePoolAmount: -1 });
hackathonSchema.index({ domains: 1 });
hackathonSchema.index({ organizerType: 1, difficulty: 1, level: 1 });
hackathonSchema.index({ geoPoint: '2dsphere' }, { sparse: true });

hackathonSchema.index({
  title: 'text',
  description: 'text',
  organizerName: 'text',
  domains: 'text',
  skills: 'text',
  'location.city': 'text',
  'location.state': 'text',
});

export const Hackathon = mongoose.model('Hackathon', hackathonSchema);
