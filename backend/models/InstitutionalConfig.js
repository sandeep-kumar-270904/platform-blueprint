const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    headName: { type: String, trim: true, default: '' },
    headUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const programSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    degreeLevel: { type: String, trim: true, default: 'Undergraduate' },
    durationYears: { type: Number, default: 4, min: 1, max: 8 },
    departmentCode: { type: String, trim: true, uppercase: true, default: '' },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const batchSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    departmentCode: { type: String, trim: true, uppercase: true, default: '' },
    graduationYear: { type: Number, required: true },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const institutionalConfigSchema = new mongoose.Schema(
  {
    configKey: { type: String, unique: true, default: 'default' },
    institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null, index: true },
    institutionName: { type: String, trim: true, default: 'StudentHub Campus Network' },
    shortCode: { type: String, trim: true, uppercase: true, default: 'CAMPUS' },
    domain: { type: String, trim: true, lowercase: true, default: '' },
    academicSystem: { type: String, enum: ['semester', 'trimester', 'quarter'], default: 'semester' },
    currentAcademicYear: { type: String, trim: true, default: '2026-2027' },
    currentSemester: { type: String, trim: true, default: 'Semester 1' },
    departments: { type: [departmentSchema], default: [] },
    programs: { type: [programSchema], default: [] },
    academicYears: {
      type: [String],
      default: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'],
    },
    sections: { type: [String], default: ['A', 'B', 'C', 'D'] },
    semesters: {
      type: [String],
      default: [
        'Semester 1',
        'Semester 2',
        'Semester 3',
        'Semester 4',
        'Semester 5',
        'Semester 6',
        'Semester 7',
        'Semester 8',
      ],
    },
    batches: { type: [batchSchema], default: [] },
    featureFlags: {
      selfRegistrationEnabled: { type: Boolean, default: true },
      requireInstitutionVerification: { type: Boolean, default: false },
      requireEventApproval: { type: Boolean, default: true },
      requireContentApproval: { type: Boolean, default: false },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('InstitutionalConfig', institutionalConfigSchema);
