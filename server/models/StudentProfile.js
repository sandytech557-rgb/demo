import mongoose from 'mongoose';

const deviceLocationSchema = new mongoose.Schema(
  {
    country: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    district: { type: String, default: '', trim: true },
    pinCode: { type: String, default: '', trim: true },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    detectedAt: { type: Date, default: null },
  },
  { _id: false }
);

const studentProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    collegeName: { type: String, required: true, trim: true, maxlength: 200 },
    collegeCity: { type: String, required: true, trim: true, maxlength: 100 },
    collegeState: { type: String, required: true, trim: true, maxlength: 100 },
    collegePincode: {
      type: String,
      required: true,
      trim: true,
      match: [/^\d{6}$/, 'College PIN code must be a valid 6-digit number.'],
    },
    course: { type: String, required: true, trim: true, default: 'B.Tech', maxlength: 60 },
    branch: { type: String, required: true, trim: true, default: 'CSE', maxlength: 80 },
    currentYear: { type: String, required: true, trim: true, default: '3rd', maxlength: 20 },
    collegeWebsite: { type: String, default: '', trim: true, maxlength: 300 },
    studentEmail: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
    universityName: { type: String, default: '', trim: true, maxlength: 200 },
    // Primary reference coordinates resolved strictly for the student's COLLEGE location
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    locationPermission: {
      type: String,
      enum: ['prompt', 'granted', 'denied', 'unavailable', 'manual'],
      default: 'prompt',
    },
    // Current device location kept explicitly separate from college campus location
    deviceLocation: { type: deviceLocationSchema, default: null },
  },
  { timestamps: true, collection: 'StudentProfiles' }
);

studentProfileSchema.index({ collegeCity: 1, collegeState: 1 });
studentProfileSchema.index({ collegePincode: 1 });

export const StudentProfile = mongoose.model('StudentProfile', studentProfileSchema);
