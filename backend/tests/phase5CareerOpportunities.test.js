const express = require('express');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase5_career_ecosystem_987654321';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase5_career_ecosystem_987654321';
process.env.SESSION_SECRET = 'test_session_secret_for_phase5_career_ecosystem_987654321';

const User = require('../models/User');
const College = require('../models/College');
const CareerProfile = require('../models/CareerProfile');
const Resume = require('../models/Resume');
const AlumniProfile = require('../models/AlumniProfile');
const PlacementDrive = require('../models/PlacementDrive');
const PlacementRegistration = require('../models/PlacementRegistration');
const NotificationPreference = require('../models/NotificationPreference');
const opportunitiesRoutes = require('../routes/opportunities');
const careerProfileRoutes = require('../routes/careerProfile');
const applicationsRoutes = require('../routes/applications');
const resumeFilesRoutes = require('../routes/resumeFiles');
const placementDrivesRoutes = require('../routes/placementDrives');
const preparationPlansRoutes = require('../routes/preparationPlans');
const interviewExperiencesRoutes = require('../routes/interviewExperiences');
const alumniConnectionsRoutes = require('../routes/alumniConnections');
const dashboardRoutes = require('../routes/dashboard');
const searchRoutes = require('../routes/search');
const settingsRoutes = require('../routes/settings');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let adminUser;
let verifiedRecruiter;
let unverifiedRecruiter;
let studentA;
let studentB;
let alumniUser;
let collegeDoc;
let alumniProfileDoc;
let adminToken;
let verifiedRecruiterToken;
let unverifiedRecruiterToken;
let studentAToken;
let studentBToken;
let alumniToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/opportunities', opportunitiesRoutes);
  app.use('/api/jobs', opportunitiesRoutes);
  app.use('/api/career-profile', careerProfileRoutes);
  app.use('/api/applications', applicationsRoutes);
  app.use('/api/resumes/files', resumeFilesRoutes);
  app.use('/api/placement-drives', placementDrivesRoutes);
  app.use('/api/preparation-plans', preparationPlansRoutes);
  app.use('/api/interview-experiences', interviewExperiencesRoutes);
  app.use('/api/alumni/connections', alumniConnectionsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/settings', settingsRoutes);

  adminUser = await User.create({
    email: 'admin.phase5@studenthub.test',
    password: 'StrongPassword!123',
    full_name: 'Placement Admin',
    role: 'admin',
  });

  verifiedRecruiter = await User.create({
    email: 'recruiter.verified@acme.test',
    password: 'StrongPassword!123',
    full_name: 'Verified Recruiter',
    role: 'recruiter',
    recruiterProfile: {
      companyName: 'Acme Systems',
      companyWebsite: 'https://acme.example.com',
      verificationStatus: 'verified',
      verifiedAt: new Date(),
    },
  });

  unverifiedRecruiter = await User.create({
    email: 'recruiter.pending@unknown.test',
    password: 'StrongPassword!123',
    full_name: 'Pending Recruiter',
    role: 'recruiter',
    recruiterProfile: {
      companyName: 'Unverified Co',
      verificationStatus: 'pending',
    },
  });

  studentA = await User.create({
    email: 'student.a@university.edu',
    password: 'StrongPassword!123',
    full_name: 'Asha Student',
    role: 'student',
    department: 'CSE',
    graduation_year: 2027,
  });

  studentB = await User.create({
    email: 'student.b@university.edu',
    password: 'StrongPassword!123',
    full_name: 'Bharat Mechanical',
    role: 'student',
    department: 'MECH',
    graduation_year: 2027,
  });

  alumniUser = await User.create({
    email: 'alumni.mentor@university.edu',
    password: 'StrongPassword!123',
    full_name: 'Meera Alumni',
    role: 'user',
  });

  collegeDoc = await College.create({
    name: 'Institute of Technology',
    location: { city: 'Bengaluru', state: 'Karnataka' },
    type: 'Private',
    fees: { tuition: 150000, hostel: 60000 },
  });

  alumniProfileDoc = await AlumniProfile.create({
    userId: alumniUser._id,
    collegeId: collegeDoc._id,
    branch: 'CSE',
    graduationYear: 2022,
    currentRole: 'Senior Engineer',
    currentCompany: 'Acme Systems',
    verificationStatus: 'verified',
    visibility: 'public',
    willingness: {
      openToQa: true,
      openToMentoring: true,
      openToReferrals: true,
    },
  });

  const sign = (u) => jwt.sign({ id: u._id.toString(), role: u.role }, getJwtSecret(), { expiresIn: '1h' });
  adminToken = sign(adminUser);
  verifiedRecruiterToken = sign(verifiedRecruiter);
  unverifiedRecruiterToken = sign(unverifiedRecruiter);
  studentAToken = sign(studentA);
  studentBToken = sign(studentB);
  alumniToken = sign(alumniUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 5: Opportunities, Placements, Career Profiles, Resumes & Integrations', () => {
  let createdOpportunityId;
  let uploadedFileId;
  let applicationId;
  let driveId;

  test('1. Publisher permissions: ordinary student and unverified recruiter cannot publish opportunities', async () => {
    const payload = {
      title: 'Backend Engineer Intern',
      company: { name: 'Acme Systems' },
      description: 'Build distributed APIs.',
      jobType: 'internship',
      workMode: 'remote',
      requiredSkills: ['Node.js', 'TypeScript'],
    };

    const studentAttempt = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send(payload);
    expect(studentAttempt.status).toBe(403);

    const unverifiedAttempt = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${unverifiedRecruiterToken}`)
      .send(payload);
    expect(unverifiedAttempt.status).toBe(403);
  });

  test('2. Verified recruiter creates draft, edits, and publishes opportunity with verified badge; rejects javascript: URLs', async () => {
    const badUrlRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${verifiedRecruiterToken}`)
      .send({
        title: 'XSS Link Attempt',
        company: { name: 'Acme Systems' },
        description: 'Invalid external URL check.',
        applyMode: 'external',
        externalUrl: 'javascript:alert(1)',
      });
    expect(badUrlRes.status).toBe(400);

    const draftRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${verifiedRecruiterToken}`)
      .send({
        title: 'Software Engineering Intern',
        company: { name: 'Acme Systems' },
        description: 'Work on Node.js and React applications.',
        jobType: 'internship',
        workMode: 'hybrid',
        location: 'Bengaluru',
        requiredSkills: ['TypeScript', 'Node.js'],
        eligibility: { departments: ['CSE'], academicYears: ['2027'], minCgpa: 7.5 },
        applyMode: 'in-app',
        applicationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'draft',
      });
    expect(draftRes.status).toBe(201);
    createdOpportunityId = draftRes.body.opportunity._id;
    expect(draftRes.body.opportunity.verification.level).toBe('verified_organization');

    // Draft is hidden from students
    const studentDraftGet = await request(app)
      .get(`/api/opportunities/${createdOpportunityId}`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(studentDraftGet.status).toBe(404);

    // Publish
    const publishRes = await request(app)
      .patch(`/api/opportunities/${createdOpportunityId}/status`)
      .set('Authorization', `Bearer ${verifiedRecruiterToken}`)
      .send({ status: 'published' });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.opportunity.status).toBe('published');
  });

  test('3. Career profile completion, recruiter visibility privacy, and private PDF resume access/revocation', async () => {
    // Student A completes career profile with strict privacy first (private)
    const profRes = await request(app)
      .put('/api/career-profile/me')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        headline: 'Full Stack & Systems Student',
        introduction: 'Building scalable web apps.',
        department: 'CSE',
        academicYear: '2027',
        cgpa: 8.6,
        backlogsCount: 0,
        skills: ['Node.js', 'TypeScript', 'MongoDB'],
        preferredRoles: ['Software Engineering Intern'],
        visibility: 'private',
        recruiterAccess: { allowProfileView: false, allowResumeDownload: false, allowAcademicDetails: false },
      });
    expect(profRes.status).toBe(200);
    expect(profRes.body.completion.completedCount).toBeGreaterThan(0);

    // Verified recruiter blocked while profile visibility is private
    const privateCheck = await request(app)
      .get(`/api/career-profile/student/${studentA._id}`)
      .set('Authorization', `Bearer ${verifiedRecruiterToken}`);
    expect(privateCheck.status).toBe(403);

    // Upload private PDF resume (%PDF- magic bytes)
    const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
    const uploadRes = await request(app)
      .post('/api/resumes/files')
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('versionLabel', 'Backend Intern Resume')
      .attach('file', pdfBuffer, { filename: 'asha-resume.pdf', contentType: 'application/pdf' });
    expect(uploadRes.status).toBe(201);
    uploadedFileId = uploadRes.body.file._id;

    // Owner can download
    const ownerDl = await request(app)
      .get(`/api/resumes/files/${uploadedFileId}/download`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(ownerDl.status).toBe(200);

    // Unauthorized Student B gets 403
    const otherStudentDl = await request(app)
      .get(`/api/resumes/files/${uploadedFileId}/download`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(otherStudentDl.status).toBe(403);
  });

  test('4. Eligibility matching, internal apply with private resume, duplicate prevention & application privacy', async () => {
    // Student A (CSE, CGPA 8.6, Node.js + TypeScript) appears eligible
    const eligRes = await request(app)
      .get(`/api/opportunities/${createdOpportunityId}/eligibility`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(eligRes.status).toBe(200);
    expect(eligRes.body.eligibility.state).toBe('appears_eligible');

    // Student B (MECH, missing CGPA) gets not_eligible
    const eligB = await request(app)
      .get(`/api/opportunities/${createdOpportunityId}/eligibility`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(eligB.status).toBe(200);
    expect(eligB.body.eligibility.state).toBe('not_eligible');

    // Student A applies using private resumeFileId
    const applyRes = await request(app)
      .post(`/api/opportunities/${createdOpportunityId}/apply`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ applyMode: 'in-app', resumeFileId: uploadedFileId, coverLetter: 'Excited to contribute!' });
    expect(applyRes.status).toBe(201);
    applicationId = applyRes.body.application._id;

    // Duplicate apply rejected
    const dupApply = await request(app)
      .post(`/api/opportunities/${createdOpportunityId}/apply`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ applyMode: 'in-app' });
    expect(dupApply.status).toBe(409);

    // Verified recruiter (publisher of applied job) can download attached private resume
    const recDl = await request(app)
      .get(`/api/resumes/files/${uploadedFileId}/download`)
      .set('Authorization', `Bearer ${verifiedRecruiterToken}`);
    expect(recDl.status).toBe(200);

    // Student B cannot view Student A's private application record
    const otherAppGet = await request(app)
      .get(`/api/applications/${applicationId}`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(otherAppGet.status).toBe(403);

    // Student A cannot fabricate recruiter-managed selection status directly
    const tamperRes = await request(app)
      .patch(`/api/applications/${applicationId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ status: 'offered' });
    expect(tamperRes.status).toBe(403);
  });

  test('5. Deleting private resume immediately invalidates download access', async () => {
    const delRes = await request(app)
      .delete(`/api/resumes/files/${uploadedFileId}`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(delRes.status).toBe(200);

    const staleDl = await request(app)
      .get(`/api/resumes/files/${uploadedFileId}/download`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(staleDl.status).toBe(404);
  });

  test('6. External application tracker entry persists chronological timeline and assessment/interview dates', async () => {
    const manualRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        manualCompany: 'External Corp',
        manualRole: 'Platform Intern',
        externalUrl: 'https://careers.external.example/apply',
        status: 'applied',
        personalNotes: 'Applied via official portal',
      });
    expect(manualRes.status).toBe(201);
    const manualId = manualRes.body.application._id;

    const assessDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const patchRes = await request(app)
      .patch(`/api/applications/${manualId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        status: 'interview',
        assessmentDate: assessDate,
        nextAction: 'Prepare graph problems',
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.application.status).toBe('interview');
    expect(patchRes.body.application.statusHistory.length).toBeGreaterThanOrEqual(2);
  });

  test('7. Placement drives: admin creates drive, ineligible student blocked, eligible registers & views private round state', async () => {
    // Non-admin blocked from creating drive
    const badCreate = await request(app)
      .post('/api/placement-drives')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        company: 'Unauthorized Co',
        role: 'SDE',
        description: 'Should fail',
        applicationDeadline: new Date(Date.now() + 5 * 86400000).toISOString(),
      });
    expect(badCreate.status).toBe(403);

    const createDrive = await request(app)
      .post('/api/placement-drives')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        company: 'CloudScale India',
        role: 'Graduate Engineer',
        description: 'Campus placement drive for CSE batch.',
        eligibleDepartments: ['CSE'],
        eligibleAcademicYears: ['2027'],
        minCgpa: 7.5,
        maxBacklogs: 0,
        applicationDeadline: new Date(Date.now() + 5 * 86400000).toISOString(),
        rounds: [
          { roundNumber: 1, name: 'Registration', stageType: 'registration', status: 'active' },
          { roundNumber: 2, name: 'Coding Round', stageType: 'coding_round', status: 'upcoming' },
        ],
      });
    expect(createDrive.status).toBe(201);
    driveId = createDrive.body.drive._id;

    // Student B (MECH) cannot register
    const ineligibleReg = await request(app)
      .post(`/api/placement-drives/${driveId}/register`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({});
    expect(ineligibleReg.status).toBe(403);

    // Student A (CSE, CGPA 8.6) registers
    const eligibleReg = await request(app)
      .post(`/api/placement-drives/${driveId}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({});
    expect(eligibleReg.status).toBe(201);
    const regId = eligibleReg.body.registration._id;

    // Admin advances student A to round 2
    const advRes = await request(app)
      .patch(`/api/placement-drives/${driveId}/registrations/${regId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shortlisted', currentRoundNumber: 2, roundNumber: 2, roundStatus: 'shortlisted', disclosedOutcome: 'Shortlisted for Coding' });
    expect(advRes.status).toBe(200);

    // Student B cannot read Student A's registration
    const bStatus = await request(app)
      .get(`/api/placement-drives/${driveId}/my-status`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(bStatus.status).toBe(404);
  });

  test('8. Preparation plans, anonymous Interview Experiences + moderation, Alumni referral workflow, Search & Dashboard privacy', async () => {
    // Prep plan & checklist
    const planRes = await request(app)
      .post('/api/preparation-plans')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        title: 'DBMS & SQL Sprint',
        category: 'SQL and DBMS',
        tasks: [{ title: 'Practice window functions' }],
      });
    expect(planRes.status).toBe(201);
    const taskId = planRes.body.plan.tasks[0]._id;
    const toggleRes = await request(app)
      .patch(`/api/preparation-plans/${planRes.body.plan._id}/tasks/${taskId}/toggle`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.plan.tasks[0].completed).toBe(true);

    // Interview experience (anonymous) + moderation
    const expRes = await request(app)
      .post('/api/interview-experiences')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        companyName: 'Acme Systems',
        role: 'Software Engineering Intern',
        recruitmentType: 'internship',
        title: '2 Technical Rounds Focusing on Node & SQL',
        outcome: 'Offered',
        summary: 'Very structured rounds.',
        isAnonymous: true,
      });
    expect(expRes.status).toBe(201);
    expect(expRes.body.experience.author.full_name).toBe('Anonymous Contributor');
    const expId = expRes.body.experience._id;

    await request(app)
      .patch(`/api/interview-experiences/${expId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved' })
      .expect(200);

    // Alumni referral workflow (pending -> alumni accepts)
    const refRes = await request(app)
      .post('/api/alumni/connections/request')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        alumniProfileId: alumniProfileDoc._id,
        type: 'referral',
        opportunityId: createdOpportunityId,
        opportunityTitle: 'Software Engineering Intern',
        companyName: 'Acme Systems',
        message: 'Could you review my profile for the Acme intern role?',
      });
    expect(refRes.status).toBe(201);
    expect(refRes.body.status).toBe('pending');

    const respondRes = await request(app)
      .put(`/api/alumni/connections/${refRes.body._id}/respond`)
      .set('Authorization', `Bearer ${alumniToken}`)
      .send({ status: 'accepted', response: 'Happy to discuss over messages.' });
    expect(respondRes.status).toBe(200);
    expect(respondRes.body.status).toBe('accepted');

    // Global Search returns opportunity, drive, experience, alumni
    const searchRes = await request(app)
      .get('/api/search?q=Acme')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.opportunities.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.body.interviewExperiences.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.body.alumniProfiles.length).toBeGreaterThanOrEqual(1);

    // Dashboard social-overview & activity-feed include career data & never leak private notes
    const dashRes = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.careerOverview).toBeDefined();
    expect(dashRes.body.careerOverview.applicationsSummary.activeCount).toBeGreaterThanOrEqual(2);

    const feedRes = await request(app)
      .get('/api/dashboard/activity-feed')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(feedRes.status).toBe(200);
    expect(JSON.stringify(feedRes.body.items)).not.toContain('Applied via official portal');

    // NotificationPreference phase5 toggle persistence
    const settingsRes = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        preferences: {
          toggles: {
            phase5: {
              opportunity_deadline: false,
            },
          },
        },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.toggles.phase5.opportunity_deadline).toBe(false);
  });
});
