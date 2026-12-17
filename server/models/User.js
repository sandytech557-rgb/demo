import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: '' },
    googleId: { type: String, unique: true, sparse: true },
    avatar: { type: String, default: '', trim: true },
    authProvider: { type: String, enum: ['local', 'google', 'both'], default: 'local' },
    emailVerified: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    loginCount: { type: Number, default: 0 },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    collegeName: { type: String, default: '', trim: true },
    universityName: { type: String, default: '', trim: true },
    collegeWebsite: { type: String, default: '', trim: true },
    degree: { type: String, default: 'B.Tech', trim: true },
    branch: {
      type: String,
      default: 'CSE',
      trim: true,
    },
    currentYear: { type: Number, min: 1, max: 5, default: 3 },
    graduationYear: { type: Number, default: 2027 },
    city: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    pinCode: { type: String, default: '', trim: true },
    skills: [{ type: String, trim: true }],
    githubUrl: { type: String, default: '', trim: true },
    linkedinUrl: { type: String, default: '', trim: true },
    locationPermission: {
      type: String,
      enum: ['prompt', 'granted', 'denied', 'unavailable', 'manual'],
      default: 'prompt',
    },
    deviceLocation: {
      country: { type: String, default: '' },
      state: { type: String, default: '' },
      city: { type: String, default: '' },
      district: { type: String, default: '' },
      pinCode: { type: String, default: '' },
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
      detectedAt: { type: Date, default: null },
    },
    locationPreference: {
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pinCode: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      radiusKm: { type: Number, default: 100 },
      autoDetect: { type: Boolean, default: true },
    },
  },
  { timestamps: true, collection: 'Users' }
);

userSchema.index({ branch: 1, city: 1, state: 1 });

export const User = mongoose.model('User', userSchema);
