const mongoose = require('mongoose');

const careerProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  headline: { type: String, trim: true, maxlength: 180, default: '' },
  introduction: { type: String, trim: true, maxlength: 2000, default: '' },
  department: { type: String, trim: true, maxlength: 120, default: '' },
  academicYear: { type: String, trim: true, maxlength: 40, default: '' },
  cgpa: { type: Number, min: 0, max: 10, default: null },
  backlogsCount: { type: Number, min: 0, default: null },
  careerInterests: [{ type: String, trim: true }],
  preferredRoles: [{ type: String, trim: true }],
  preferredLocations: [{ type: String, trim: true }],
  skills: [{ type: String, trim: true }],
  technicalSkills: [{ type: String, trim: true }],
  projects: [{
    title: { type: String, trim: true, required: true },
    description: { type: String, trim: true, default: '' },
    techStack: [{ type: String, trim: true }],
    liveUrl: { type: String, trim: true, default: '' },
    repoUrl: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '' }
  }],
  workExperience: [{
    company: { type: String, trim: true, required: true },
    role: { type: String, trim: true, required: true },
    location: { type: String, trim: true, default: '' },
    startDate: { type: String, trim: true, default: '' },
    endDate: { type: String, trim: true, default: '' },
    isCurrent: { type: Boolean, default: false },
    summary: { type: String, trim: true, default: '' }
  }],
  internships: [{
    company: { type: String, trim: true, required: true },
    role: { type: String, trim: true, required: true },
    location: { type: String, trim: true, default: '' },
    startDate: { type: String, trim: true, default: '' },
    endDate: { type: String, trim: true, default: '' },
    summary: { type: String, trim: true, default: '' }
  }],
  certifications: [{
    name: { type: String, trim: true, required: true },
    issuer: { type: String, trim: true, default: '' },
    issueDate: { type: String, trim: true, default: '' },
    credentialUrl: { type: String, trim: true, default: '' }
  }],
  education: [{
    institution: { type: String, trim: true, required: true },
    degree: { type: String, trim: true, default: '' },
    fieldOfStudy: { type: String, trim: true, default: '' },
    startYear: { type: String, trim: true, default: '' },
    endYear: { type: String, trim: true, default: '' },
    grade: { type: String, trim: true, default: '' }
  }],
  achievements: [{
    title: { type: String, trim: true, required: true },
    description: { type: String, trim: true, default: '' },
    date: { type: String, trim: true, default: '' }
  }],
  portfolioUrl: { type: String, trim: true, default: '' },
  githubUrl: { type: String, trim: true, default: '' },
  linkedinUrl: { type: String, trim: true, default: '' },
  preferredResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  preferredResumeFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument', default: null },
  visibility: {
    type: String,
    enum: ['private', 'alumni', 'verified_recruiters', 'campus_placement'],
    default: 'private'
  },
  recruiterAccess: {
    allowProfileView: { type: Boolean, default: false },
    allowResumeDownload: { type: Boolean, default: false },
    allowAcademicDetails: { type: Boolean, default: false },
    allowContact: { type: Boolean, default: false }
  }
}, { timestamps: true });

careerProfileSchema.index({ visibility: 1, department: 1, academicYear: 1 });
careerProfileSchema.index({ skills: 1 });
careerProfileSchema.index({ technicalSkills: 1 });

module.exports = mongoose.model('CareerProfile', careerProfileSchema);
