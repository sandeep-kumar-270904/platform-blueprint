const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./db');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const logger = require('./utils/logger');
const { startCron } = require('./jobs/classroomCron');
const { startStudyGroupCron } = require('./jobs/studyGroupCron');
const { startRoommateDigestCron } = require('./jobs/roommateDigestCron');
const { startJob: startFraudDetectionCron } = require('./jobs/fraudDetectionJob');
const { startSlotExpirationWorker } = require('./workers/slotExpirationWorker');
const { startQuoteExpirationWorker } = require('./workers/quoteExpirationWorker');
const { startLearningResourceCron } = require('./jobs/learningResourceCron');
const { startCareerRemindersCron } = require('./jobs/careerRemindersCron');
const { startLearningRemindersCron } = require('./jobs/learningRemindersCron');
const { startAnnouncementCron } = require('./jobs/announcementCron');
const mongoose = require('mongoose');
const User = require('./models/User');
const StudyGroup = require('./models/StudyGroup');
const VirtualClassroom = require('./models/VirtualClassroom');
const ClassroomParticipant = require('./models/ClassroomParticipant');
const RoommateConnection = require('./models/RoommateConnection');
const RoommateGroup = require('./models/RoommateGroup');
const BrainstormSession = require('./models/BrainstormSession');
const { getSessionSecret, validateDeploymentSecrets } = require('./config/secrets');
const { validateStartupEnv, isCronDisabled } = require('./config/env');
const { corsOriginValidator } = require('./config/cors');
const {
  authenticateSocket,
  isValidObjectId,
  attachSocketRateLimiter
} = require('./sockets/socketSecurity');

// Determine environment and load local env file only when present (hosts like Render inject process.env directly)
const envFile = process.env.NODE_ENV === 'production' ? '.env.production' : 
                process.env.NODE_ENV === 'staging' ? '.env.staging' : '.env';
const envPath = path.resolve(__dirname, envFile);
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
}

// Fail fast in deployed environments if required secrets or core env vars are missing/invalid
const startupEnvSummary = validateStartupEnv();
if (startupEnvSummary.warnings.length > 0) {
  startupEnvSummary.warnings.forEach((w) => logger.warn(w));
}

const http = require('http');
const salaryRoutes = require('./routes/salary');
const communityFeedRoutes = require('./routes/communityFeed');
const collegeQARoutes = require('./routes/collegeQA');
const collegeApplicationsRoutes = require('./routes/collegeApplications');
const { Server } = require('socket.io');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://meet.jit.si; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: http: data: blob:; media-src 'self' https: http: blob:; connect-src 'self' https: http: wss: ws:; frame-src 'self' https://drive.google.com https://docs.google.com https://meet.jit.si https://challenges.cloudflare.com https://checkout.stripe.com https://www.youtube.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
  );
  next();
});
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginValidator,
    methods: ["GET", "POST"],
    credentials: true
  }
});
app.set('io', io);

// Connect to MongoDB
connectDB().then(async () => {
  try {
    if (!isCronDisabled()) {
      const cronService = require('./services/cronService');
      cronService.init(io);
      startCron();
      startStudyGroupCron();
      startFraudDetectionCron();
      startSlotExpirationWorker();
      startQuoteExpirationWorker();
      startLearningResourceCron();
      startCareerRemindersCron();
      startLearningRemindersCron();
      startRoommateDigestCron(io);
      startAnnouncementCron(io);
    } else {
      logger.info('Background cron jobs disabled (DISABLE_CRONS=true or test environment).');
    }

    const notificationService = require('./services/notificationService');
    notificationService.init(io);

    // Note: Administrator provisioning is handled exclusively via backend/scripts/provisionAdmin.js
    // Seed DSA problems if empty
    const DSAProblem = require('./models/DSAProblem');
    const problemCount = await DSAProblem.countDocuments();
    if (problemCount === 0) {
      const problems = [
        { title: "Two Sum", difficulty: "Easy", topic: "Arrays", companies: ["Google", "Amazon", "Facebook"], link: "https://leetcode.com/problems/two-sum/" },
        { title: "Best Time to Buy and Sell Stock", difficulty: "Easy", topic: "Arrays", companies: ["Amazon", "Microsoft"], link: "https://leetcode.com/problems/best-time-to-buy-and-sell-stock/" },
        { title: "Contains Duplicate", difficulty: "Easy", topic: "Arrays", companies: ["Google", "Apple"], link: "https://leetcode.com/problems/contains-duplicate/" },
        { title: "Product of Array Except Self", difficulty: "Medium", topic: "Arrays", companies: ["Facebook", "Amazon"], link: "https://leetcode.com/problems/product-of-array-except-self/" },
        { title: "Maximum Subarray", difficulty: "Medium", topic: "Arrays", companies: ["Microsoft", "LinkedIn"], link: "https://leetcode.com/problems/maximum-subarray/" },
        { title: "Climbing Stairs", difficulty: "Easy", topic: "DP", companies: ["Amazon", "Google"], link: "https://leetcode.com/problems/climbing-stairs/" },
        { title: "Coin Change", difficulty: "Medium", topic: "DP", companies: ["Amazon", "Microsoft"], link: "https://leetcode.com/problems/coin-change/" },
        { title: "Longest Increasing Subsequence", difficulty: "Medium", topic: "DP", companies: ["Google", "Facebook"], link: "https://leetcode.com/problems/longest-increasing-subsequence/" },
        { title: "Word Break", difficulty: "Medium", topic: "DP", companies: ["Amazon", "Facebook"], link: "https://leetcode.com/problems/word-break/" },
        { title: "Number of Islands", difficulty: "Medium", topic: "Graphs", companies: ["Amazon", "Google", "Facebook"], link: "https://leetcode.com/problems/number-of-islands/" },
        { title: "Clone Graph", difficulty: "Medium", topic: "Graphs", companies: ["Facebook", "Amazon"], link: "https://leetcode.com/problems/clone-graph/" },
        { title: "Course Schedule", difficulty: "Medium", topic: "Graphs", companies: ["Google", "Amazon"], link: "https://leetcode.com/problems/course-schedule/" },
        { title: "Alien Dictionary", difficulty: "Hard", topic: "Graphs", companies: ["Facebook", "Google"], link: "https://leetcode.com/problems/alien-dictionary/" },
        { title: "Invert Binary Tree", difficulty: "Easy", topic: "Trees", companies: ["Google"], link: "https://leetcode.com/problems/invert-binary-tree/" },
        { title: "Maximum Depth of Binary Tree", difficulty: "Easy", topic: "Trees", companies: ["Amazon", "Microsoft"], link: "https://leetcode.com/problems/maximum-depth-of-binary-tree/" },
        { title: "Binary Tree Level Order Traversal", difficulty: "Medium", topic: "Trees", companies: ["Facebook", "Amazon"], link: "https://leetcode.com/problems/binary-tree-level-order-traversal/" },
        { title: "Serialize and Deserialize Binary Tree", difficulty: "Hard", topic: "Trees", companies: ["Google", "Amazon"], link: "https://leetcode.com/problems/serialize-and-deserialize-binary-tree/" }
      ];
      await DSAProblem.insertMany(problems);
      console.log('Seeded DSA problems.');
    }

    // Seed Company Prep data if empty
    const CompanyPrep = require('./models/CompanyPrep');
    const companyCount = await CompanyPrep.countDocuments();
    if (companyCount === 0) {
      const companies = [
        {
          name: "Google",
          logoUrl: "https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg",
          companyType: "Product-based",
          overview: {
            hiringStages: ["Online Assessment", "Phone Screen", "Onsite Interviews (4-5 rounds)"],
            eligibilityCriteria: "B.Tech/M.Tech with 70%+ aggregate. Strong problem solving skills.",
            typicalRoles: ["Software Engineer", "Site Reliability Engineer"]
          },
          technicalQuestions: [
            { question: "Design a distributed rate limiter.", approach: "Use Token Bucket algorithm with Redis for state storage. Discuss scalability and latency.", difficulty: "Hard", category: "System Design" },
            { question: "Find median of two sorted arrays.", approach: "Use binary search on the smaller array to partition them equally.", difficulty: "Hard", category: "Arrays" }
          ],
          hrTips: [
            { question: "Tell me about a time you failed.", guidance: "Focus on what you learned and how you adapted. Be honest and show a growth mindset.", category: "Behavioral" }
          ]
        },
        {
          name: "Amazon",
          logoUrl: "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
          companyType: "Product-based",
          overview: {
            hiringStages: ["Online Assessment (2 coding questions + LP)", "Phone Interview", "Loop Interviews (3-4 rounds)"],
            eligibilityCriteria: "B.Tech/M.Tech in CS/IT. No active backlogs.",
            typicalRoles: ["SDE I", "Cloud Support Associate"]
          },
          technicalQuestions: [
            { question: "Implement an LRU Cache.", approach: "Use a doubly linked list combined with a hash map for O(1) operations.", difficulty: "Medium", category: "Design" },
            { question: "Number of Islands.", approach: "Use BFS or DFS to traverse the matrix and count connected components of 1s.", difficulty: "Medium", category: "Graphs" }
          ],
          hrTips: [
            { question: "Amazon Leadership Principles", guidance: "Prepare a story for each of the 16 Leadership Principles using the STAR method.", category: "Behavioral" }
          ]
        },
        {
          name: "TCS",
          logoUrl: "https://upload.wikimedia.org/wikipedia/commons/b/b1/Tata_Consultancy_Services_Logo.svg",
          companyType: "Service-based",
          overview: {
            hiringStages: ["NQT (Cognitive + Coding)", "Technical Interview", "HR Interview"],
            eligibilityCriteria: "Minimum 60% throughout academics. Maximum 1 active backlog.",
            typicalRoles: ["Ninja Developer", "Digital Innovator"]
          },
          technicalQuestions: [
            { question: "Reverse a linked list.", approach: "Use three pointers (prev, curr, next) to reverse links iteratively.", difficulty: "Easy", category: "Linked List" },
            { question: "Difference between abstract class and interface.", approach: "Explain multiple inheritance, default methods, and constructor presence in abstract classes.", difficulty: "Easy", category: "OOP" }
          ],
          hrTips: [
            { question: "Why TCS?", guidance: "Mention their global presence, learning opportunities, and work culture.", category: "Motivation" }
          ]
        }
      ];
      const insertedCompanies = await CompanyPrep.insertMany(companies);
      console.log('Seeded Company Prep data.');

      const amazon = insertedCompanies.find(c => c.name === 'Amazon');
      if (amazon) {
        const OADefinition = require('./models/OADefinition');
        const countOA = await OADefinition.countDocuments();
        if (countOA === 0) {
          await OADefinition.create({
            company: amazon._id,
            name: 'Amazon SDE-1 Official Assessment',
            description: 'This simulation matches the exact pattern of the Amazon SDE-1 OA. You will have 90 minutes to complete 2 coding questions and 1 aptitude section.',
            totalDurationMinutes: 90,
            sections: [
              {
                title: 'Coding Section',
                type: 'Coding',
                questions: (await DSAProblem.find().limit(2)).map(p => p._id)
              },
              {
                title: 'Aptitude Section',
                type: 'Aptitude',
                aptitudeRules: [{ category: 'Quantitative', count: 1 }]
              }
            ]
          });
          console.log('OA Definition seeded for Amazon');
        }
      }
    }

    // Seed Mock Interview Professionals
    const User = require('./models/User');
    const MentorProfile = require('./models/MentorProfile');
    const mockInterviewerCount = await MentorProfile.countDocuments({ expertise: 'Technical Interview' });
    if (mockInterviewerCount === 0) {
      // 1. Create Users
      let alice = await User.findOne({ email: 'alice.interviewer@test.com' });
      if (!alice) {
        alice = await User.create({
          email: 'alice.interviewer@test.com',
          password: await require('bcryptjs').hash('password123', 10),
          username: 'alice_sde',
          full_name: 'Alice Smith',
          avatar_url: 'https://i.pravatar.cc/150?img=1',
          isEmailVerified: true
        });
      }
      
      let bob = await User.findOne({ email: 'bob.hr@test.com' });
      if (!bob) {
        bob = await User.create({
          email: 'bob.hr@test.com',
          password: await require('bcryptjs').hash('password123', 10),
          username: 'bob_hr',
          full_name: 'Bob Johnson',
          avatar_url: 'https://i.pravatar.cc/150?img=11',
          isEmailVerified: true
        });
      }

      // 2. Create Mentor Profiles
      await MentorProfile.create([
        {
          user_id: alice._id,
          title: 'Senior SDE',
          company: 'Amazon',
          bio: 'I conduct 100+ interviews at Amazon. Let\'s practice technical rounds!',
          expertise: ['Technical Interview', 'System Design'],
          yearsOfExperience: 5,
          pricePerHour: 0,
          verificationStatus: 'approved',
          rating: 4.8,
          reviewsCount: 24,
          totalSessions: 50,
          availabilityRules: {
            weekly: [
              { day: 'Monday', startTime: '18:00', endTime: '22:00' },
              { day: 'Wednesday', startTime: '18:00', endTime: '22:00' }
            ]
          }
        },
        {
          user_id: bob._id,
          title: 'HR Lead',
          company: 'Google',
          bio: 'Behavioral rounds can be tricky. I will help you master the STAR method.',
          expertise: ['HR Interview', 'Behavioral'],
          yearsOfExperience: 8,
          pricePerHour: 0,
          verificationStatus: 'approved',
          rating: 4.9,
          reviewsCount: 40,
          totalSessions: 110,
          availabilityRules: {
            weekly: [
              { day: 'Tuesday', startTime: '10:00', endTime: '15:00' },
              { day: 'Thursday', startTime: '10:00', endTime: '15:00' }
            ]
          }
        }
      ]);
      console.log('Seeded Mock Interview professionals.');
    }

    const Event = require('./models/Event');

    // --- 24-Hour Event Reminder Cron Job ---
    // Runs every hour (3600000 ms)
    setInterval(async () => {
      try {
        const EventRegistration = require('./models/EventRegistration');
        const notificationService = require('./services/notificationService');
        
        const now = new Date();
        const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const in25Hours = new Date(now.getTime() + 25 * 60 * 60 * 1000);

        // Find events starting between 24 and 25 hours from now that haven't been reminded
        const events = await Event.find({
          startDate: { $gte: in24Hours, $lt: in25Hours },
          reminded24h: false,
          status: 'approved'
        });

        for (const event of events) {
          const attendees = await EventRegistration.find({ eventId: event._id, status: 'registered' });
          for (const attendee of attendees) {
            await notificationService.createNotification({
              userId: attendee.userId,
              type: 'event_reminder',
              relatedContentId: event._id,
              message: `Reminder: The event "${event.title}" is starting in 24 hours!`
            });
          }
          event.reminded24h = true;
          await event.save();
        }

        // Find approved events where endDate + endTime is in the past
        // Optimization: Only query events where endDate is on or before today
        const endOfDay = new Date(now);
        endOfDay.setHours(23, 59, 59, 999);
        const allApprovedEvents = await Event.find({ 
          status: 'approved',
          endDate: { $lte: endOfDay }
        });
        for (const event of allApprovedEvents) {
          // Parse endDate and endTime
          // Note: Event.endDate is stored as Date, but might be midnight. endTime is "HH:mm".
          const endDate = new Date(event.endDate);
          if (event.endTime) {
            const [hours, minutes] = event.endTime.split(':');
            endDate.setHours(parseInt(hours, 10), parseInt(minutes, 10), 0, 0);
          }
          
          if (endDate < now) {
            // Event has passed, mark as completed
            event.lifecycleStatus = 'completed';
            await event.save();
            
            // Notify attendees to leave feedback
            const attendees = await EventRegistration.find({ eventId: event._id, status: 'registered' });
            for (const attendee of attendees) {
              await notificationService.createNotification({
                userId: attendee.userId,
                type: 'event_feedback_request',
                relatedContentId: event._id,
                message: `How was "${event.title}"? Share your feedback!`
              });
            }
          }
        }

      } catch (err) {
        console.error('Error in 24h event reminder cron:', err);
      }

      // --- Mentor Booking Reminders Cron Job (24h & 1h) ---
      try {
        const MentorBooking = require('./models/MentorBooking');
        const notificationService = require('./services/notificationService');
        const now = new Date();
        const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const in25Hours = new Date(now.getTime() + 25 * 60 * 60 * 1000);
        const in1Hour = new Date(now.getTime() + 60 * 60 * 1000);
        const in2Hours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

        // 24 Hour Reminders
        const upcoming24h = await MentorBooking.find({
          scheduledAt: { $gte: in24Hours, $lt: in25Hours },
          status: 'confirmed',
          reminded24h: { $ne: true }
        }).populate('mentorId');

        for (const booking of upcoming24h) {
          booking.reminded24h = true;
          await booking.save();
          await notificationService.createNotification({
            userId: booking.menteeId,
            type: 'placement_mock_reminder',
            message: `Your mock interview with ${booking.mentorId?.name || 'your mentor'} is in 24 hours.`,
            relatedContentId: booking._id
          });
        }

        // 1 Hour Reminders
        const upcoming1h = await MentorBooking.find({
          scheduledAt: { $gte: in1Hour, $lt: in2Hours },
          status: 'confirmed',
          reminded1h: { $ne: true }
        }).populate('mentorId');

        for (const booking of upcoming1h) {
          booking.reminded1h = true;
          await booking.save();
          await notificationService.createNotification({
            userId: booking.menteeId,
            type: 'placement_mock_reminder',
            message: `Your mock interview with ${booking.mentorId?.name || 'your mentor'} starts in 1 hour!`,
            relatedContentId: booking._id
          });
        }
      } catch (err) {
        console.error('Error in Mentor Booking reminders cron:', err);
      }

      // --- Mentor Booking Auto-Completion Cron Job ---
      try {
        const Report = require('./models/Report');
        const DailyReminder = require('./models/SentReminder');
        const notificationService = require('./services/notificationService');
        const placementGamificationService = require('./services/placementGamificationService');
        const now = new Date();
        const MentorBooking = require('./models/MentorBooking');
        
        // Find confirmed bookings that have ended
        const pastBookings = await MentorBooking.find({
          status: 'confirmed'
        }).populate('mentorId');
        
        for (const booking of pastBookings) {
          const sessionEnd = new Date(booking.scheduledAt.getTime() + (booking.durationMinutes || 60) * 60000);
          if (sessionEnd < now) {
            booking.status = 'completed';
            await booking.save();
            
            // Log completion for streaks/dashboard
            await UserActivity.create({
              user_id: booking.menteeId,
              action_type: 'mock_interview_completed',
              target_id: booking._id
            });

            // Gamification (Mock Interview XP & Challenge)
            await placementGamificationService.awardXP(booking.menteeId, 'MOCK_INTERVIEW');
            await placementGamificationService.incrementWeeklyChallenge(booking.menteeId, 'chal_mock_1', 1);

            // Check badge logic
            const completedCount = await MentorBooking.countDocuments({ menteeId: booking.menteeId, status: 'completed' });
            if (completedCount >= 5) {
              await placementGamificationService.awardBadge(booking.menteeId, 'MOCK_5');
            }

            // Prompt feedback
            await notificationService.createNotification({
              userId: booking.menteeId,
              type: 'placement_feedback_prompt',
              relatedContentId: booking._id,
              message: `Your mock interview with ${booking.mentorId?.title || 'your mentor'} is complete! Please rate your session.`
            });
          }
        }
      } catch (err) {
        console.error('Error in Mentor Booking Auto-Completion cron:', err);
      }

      // --- Placement Streak Alert Cron Job ---
      try {
        const UserActivity = require('./models/UserActivity');
        const User = require('./models/User');
        const NotificationPreference = require('./models/NotificationPreference');
        const notificationService = require('./services/notificationService');
        const now = new Date();
        
        // Find users with recent activity (within 48 hours to find those with an active streak)
        const recentActivities = await UserActivity.find({
          date: { $gte: new Date(now.getTime() - 48 * 60 * 60 * 1000) }
        });
        const activeUserIds = [...new Set(recentActivities.map(a => a.user_id.toString()))];

        for (const userId of activeUserIds) {
          // Fetch their timezone
          const pref = await NotificationPreference.findOne({ user_id: userId });
          const tz = pref?.quiet_hours?.timezone || 'UTC';
          
          // Get current local time in their timezone
          const formatter = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, hour: 'numeric' });
          const localHour = parseInt(formatter.format(now), 10);
          
          // Only send alert between 18:00 (6 PM) and 20:00 (8 PM) local time to avoid spamming
          if (localHour >= 18 && localHour <= 20) {
            // Check if they have logged activity *today* in their local timezone
            const userActivities = await UserActivity.find({ user_id: userId }).sort({ date: 1 });
            const localDays = userActivities.map(a => {
              const d = new Date(a.date);
              const df = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d); // YYYY-MM-DD
              return df;
            });
            
            const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
            
            const hasActivityToday = localDays.includes(todayStr);
            const hasActivityYesterday = localDays.includes(
              new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(now.getTime() - 24 * 60 * 60 * 1000))
            );
            
            // If they had activity yesterday but NOT today, they are about to lose their streak
            if (hasActivityYesterday && !hasActivityToday) {
              await notificationService.createNotification({
                userId,
                type: 'placement_streak_alert',
                message: "Your streak ends today — do one activity to keep it going!"
              });
            }
          }
        }
      } catch (err) {
        console.error('Error in Placement Streak Alert cron:', err);
      }

      // --- Quiz Difficulty Calibration Cron Job ---
      try {
        const calibrateDifficulty = require('./jobs/quizCalibrationJob');
        await calibrateDifficulty();
      } catch (err) {
        console.error('Error in Quiz Calibration Job:', err);
      }

      // --- 30-Day Notification Cleanup ---
      try {
        const Notification = require('./models/Notification');
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        await Notification.deleteMany({ createdAt: { $lt: thirtyDaysAgo } });
      } catch (err) {
        console.error('Error in Notification cleanup cron:', err);
      }
    }, 60 * 60 * 1000); // Check every hour
  } catch (err) {
    console.error('Seed events error:', err);
  }
});



// Middleware
app.use(cors({
  origin: corsOriginValidator,
  credentials: true
}));

// Request Logging using Morgan + Winston
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Webhooks must be parsed as raw body for signature verification
const webhooksRoutes = require('./routes/webhooks');
app.use('/api/webhooks', webhooksRoutes);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
const cookieParser = require('cookie-parser');
const sanitizeMiddleware = require('./middleware/sanitize');

// Security middlewares
app.use(sanitizeMiddleware);
const session = require('express-session');
const passport = require('./auth/passport');

app.use(cookieParser());
app.use(session({
  secret: getSessionSecret(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: process.env.COOKIE_SAMESITE || 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));
app.use(passport.initialize());
app.use(passport.session());

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}
// Serve static files from uploads folder
app.use('/uploads', express.static(uploadsDir));

// Attach io to req for routes to use
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Define Routes
app.get('/', (req, res) => res.send('Student Hub backend is running'));

let isShuttingDown = false;

function buildLivenessPayload() {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? 'connected' : 'disconnected';
  return {
    status: isShuttingDown ? 'draining' : 'ok',
    timestamp: new Date(),
    database: dbStatus,
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime())
  };
}

function buildReadinessPayload() {
  const dbReady = mongoose.connection.readyState === 1;
  const ready = !isShuttingDown && dbReady;
  const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  if (!ready) {
    return {
      ok: false,
      payload: {
        status: isShuttingDown ? 'shutting_down' : 'not_ready',
        database: dbReady ? 'connected' : 'disconnected',
        timestamp: new Date()
      }
    };
  }
  return {
    ok: true,
    payload: {
      status: 'ready',
      database: 'connected',
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: memMb,
      timestamp: new Date()
    }
  };
}

// Liveness Health Check Endpoints
const handleLivenessProbe = async (_req, res) => {
  try {
    if (isShuttingDown) {
      return res.status(503).json(buildLivenessPayload());
    }
    return res.json(buildLivenessPayload());
  } catch (error) {
    return res.status(500).json({ status: 'error', message: 'Health check failed' });
  }
};
app.get('/api/health', handleLivenessProbe);
app.get(['/api/health/live', '/health', '/health/live'], handleLivenessProbe);

// Readiness Probe Endpoints (503 when draining or MongoDB connection is unavailable)
const handleReadinessProbe = (_req, res) => {
  const { ok, payload } = buildReadinessPayload();
  return res.status(ok ? 200 : 503).json(payload);
};
app.get('/api/ready', handleReadinessProbe);
app.get(['/api/health/ready', '/health/ready'], handleReadinessProbe);

const gdRoutes = require('./routes/gd');
const gdLiveRoutes = require('./routes/gdLive');
const authRoutes = require('./routes/auth');
const settingsRoutes = require('./routes/settings');
const disputeRoutes = require('./routes/disputes');
const platformReferralRoutes = require('./routes/platformReferrals');
const notifications = require('./routes/notifications');
const studyGroups = require('./routes/studyGroups');
const placementGamificationRoutes = require('./routes/placementGamification');
const placementSearchRoutes = require('./routes/placementSearch');
const placementScheduleRoutes = require('./routes/placementSchedule');
const { requireRole } = require('./middleware/roleAuth');
const placementReferrals = require('./routes/placementReferrals');
const placementOnboarding = require('./routes/placementOnboarding');
const aptitudeRoutes = require('./routes/aptitude');
const roomRentalsRoutes = require('./routes/roomRentals');
const roomBookingsRoutes = require('./routes/roomBookings');
const roomAgreementsRoutes = require('./routes/roomAgreements');
const roomRentalChatsRoutes = require('./routes/roomRentalChats');
const roommatesRoutes = require('./routes/roommates');
const roomRentalReviewsRoutes = require('./routes/roomRentalReviews');

const adminMentorsOverviewRoutes = require('./routes/adminMentorsOverview');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 100 : 5000, // stricter limit in prod, high in dev
  message: { message: 'Too many auth requests from this IP, please try again after 15 minutes' }
});

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 1000 : 10000, // high limit in dev
  message: { message: 'Too many requests from this IP, please try again later' }
});

// Apply rate limiting to all API routes
app.use('/api/', globalLimiter);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/settings', authLimiter, settingsRoutes);
app.use('/api/notes', require('./routes/notes'));
app.use('/api/classrooms', require('./routes/classrooms'));
app.use('/api/integration', require('./routes/integration'));
app.use('/api/forum', require('./routes/forum'));
app.use('/api/qa', require('./routes/qa'));
app.use('/api/repair', require('./routes/repairRoutes'));
app.use('/api/admin/repair', require('./routes/adminRepairRoutes'));
app.use('/api/feedback', require('./routes/feedback'));
app.use('/api/room-rentals', require('./routes/roomRentals'));
app.use('/api/coach', require('./routes/coach'));

const mentorsRoutes = require('./routes/mentors');
const roommateSuggestionsRoutes = require('./routes/roommateSuggestions');
const quizzesRoutes = require('./routes/quizzes');

app.use('/api/users', require('./routes/users'));
app.use('/api/support', require('./routes/support'));
app.use('/api/product-feedback', require('./routes/productFeedback'));
app.use('/api/notifications', notifications);
app.use('/api/study-groups', studyGroups);
app.use('/api/placement-referrals', placementReferrals);
app.use('/api/placement-onboarding', placementOnboarding);
app.use('/api/aptitude', aptitudeRoutes);
app.use('/api/quizzes', quizzesRoutes);
app.use('/api/classes', require('./routes/classes'));
app.use('/api/salary', salaryRoutes);
app.use('/api/community-feed', communityFeedRoutes);
app.use('/api/gd', gdRoutes);
app.use('/api/gd-live', gdLiveRoutes);
app.use('/api/mentor', require('./routes/mentor'));

app.use('/api/insights', require('./routes/insights'));
app.use('/api/assessments', require('./routes/assessments'));
app.use('/api/scholarships/circles', require('./routes/scholarshipCircles'));
app.use('/api/admin/governance', require('./routes/adminGovernance'));
app.use('/api/institution', require('./routes/institution'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/interviews', require('./routes/interviews'));
app.use('/api/negotiation', require('./routes/negotiation'));
app.use('/api/portfolios', require('./routes/portfolios'));
app.use('/api/resume-feedback', require('./routes/feedback'));
app.use('/api/cover-letters', require('./routes/coverLetters'));
app.use('/api/events', require('./routes/events'));
app.use('/api/search', require('./routes/search'));
app.use('/api/community', require('./routes/community'));
app.use('/api/communities', require('./routes/communities'));
app.use('/api/mentors', mentorsRoutes);
app.use('/api/resumes/files', require('./routes/resumeFiles'));
app.use('/api/resumes', require('./routes/resumes'));
app.use('/api/opportunities', require('./routes/opportunities'));
app.use('/api/jobs', require('./routes/opportunities'));
app.use('/api/career-profile', require('./routes/careerProfile'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/placement-drives', require('./routes/placementDrives'));
app.use('/api/preparation-plans', require('./routes/preparationPlans'));
app.use('/api/interview-experiences', require('./routes/interviewExperiences'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/workspace-notes', require('./routes/workspaceNotes'));
app.use('/api/workspace-resources', require('./routes/workspaceResources'));
app.use('/api/study-planner', require('./routes/studyPlanner'));
app.use('/api/academic-tasks', require('./routes/academicTasks'));
app.use('/api/learning-workspace', require('./routes/learningWorkspace').router);
app.use('/api/testimonials', require('./routes/testimonials'));
app.use('/api/syllabus', require('./routes/syllabus'));
app.use('/api/templates', require('./routes/templates'));
app.use('/api/workshops', require('./routes/workshops'));
app.use('/api/dev', require('./routes/developerApi'));
app.use('/api/recommendations', require('./routes/recommendations'));
app.use('/api/success-stories', require('./routes/successStories'));
app.use('/api/certifications', require('./routes/certifications'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/recruiter', require('./routes/recruiter'));
app.use('/api/scholarships', require('./routes/scholarships'));
app.use('/api/teams', require('./routes/teams'));
app.use('/api/skill-swap', require('./routes/skillSwapRoutes'));
app.use('/api/invitations', require('./routes/invites'));
app.use('/api/invites', require('./routes/invites'));
app.use('/api/connections', require('./routes/connections'));
app.use('/api/dsa', require('./routes/dsa'));
app.use('/api/progress', require('./routes/progress'));
app.use('/api/interview-prep', require('./routes/interviewPrep'));
app.use('/api/attempts', require('./routes/attempts'));
app.use('/api/challenges', require('./routes/challenges'));
app.use('/api/tournaments', require('./routes/tournaments'));
app.use('/api/flashcards', require('./routes/flashcards'));
app.use('/api/roadmaps', require('./routes/roadmaps'));
app.use('/api/learning-sessions', require('./routes/learningSessions'));
app.use('/api/learning-progress', require('./routes/learningProgress'));
app.use('/api/note-comments', require('./routes/noteComments'));
app.use('/api/admin/collections', require('./routes/adminCrud'));
app.use('/api/admin/analytics', require('./routes/adminAnalytics'));
app.use('/api/admin/mentors', adminMentorsOverviewRoutes);
app.use('/api/admin/moderation', require('./routes/adminModeration'));
app.use('/api/admin/community', require('./routes/adminCommunity'));
app.use('/api/admin/financials', require('./routes/adminFinancials'));
app.use('/api/admin/quiz-review', require('./routes/adminQuizReview'));
app.use('/api/admin/skill-swap', require('./routes/adminSkillSwap'));
app.use('/api/offers', require('./routes/offers'));
app.use('/api/innovation', require('./routes/innovation'));
app.use('/api/career-simulator', require('./routes/careerSimulator')); // Re-route to avoid conflict
app.use('/api/career', require('./routes/career')); // New pathing endpoints
app.use('/api/colleges', require('./routes/colleges'));
app.use('/api/alumni', require('./routes/alumni'));
app.use('/api/alumni/connections', require('./routes/alumniConnections'));
app.use('/api/college-qa', require('./routes/collegeQA'));
app.use('/api/college-applications', require('./routes/collegeApplications'));
app.use('/api/comparisons', require('./routes/comparisons'));
app.use('/api/ideas', require('./routes/ideas'));
app.use('/api/brainstorm', require('./routes/brainstorm'));
app.use('/api/idea-circles', require('./routes/ideaCircles'));
app.use('/api/direct-messages', require('./routes/directMessages'));
app.use('/api/moderation', require('./routes/moderation'));
app.use('/api/amas', require('./routes/amas'));
app.use('/api/video', require('./routes/video'));
app.use('/api/calendar', require('./routes/calendar'));
app.use('/api/reminders', require('./routes/reminders'));
app.use('/api/uploads', require('./routes/uploads'));
const adminCareerOpportunitiesRoutes = require('./routes/adminCareerOpportunities');
const adminOARoutes = require('./routes/adminOA');
const adminPlacementRoutes = require('./routes/adminPlacement');

app.use('/api/admin/career-opportunities', adminCareerOpportunitiesRoutes);
app.use('/api/placement-gamification', placementGamificationRoutes);
app.use('/api/placement-search', placementSearchRoutes);
app.use('/api/placement-schedule', placementScheduleRoutes);
app.use('/api/admin/oa', adminOARoutes);
app.use('/api/admin/placement', adminPlacementRoutes);
app.use('/api/placement-resources', require('./routes/placementResources'));
app.use('/api/admin/resumes', require('./routes/adminResumes'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/ai-assistant', require('./routes/aiAssistant'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/learning-paths', require('./routes/learningPaths'));
app.use('/api/learning-resources', require('./routes/learningResources'));
app.use('/api/taxonomy', require('./routes/taxonomy'));
app.use('/api/companies', require('./routes/companies'));
app.use('/api/referrals', require('./routes/referrals'));
app.use('/api/oa', require('./routes/oa'));
app.use('/api/admin/quiz-reports', require('./routes/adminQuizReports'));
app.use('/api/live-sessions', require('./routes/liveSessions'));
app.use('/api/news', require('./routes/news'));
app.use('/api/leaderboards', require('./routes/leaderboards'));
app.use('/api/creators', require('./routes/creators'));
app.use('/api/admin/creators', require('./routes/adminCreators'));
app.use('/api/admin/quizzes-overview', require('./routes/adminQuizzesOverview'));
app.use('/api/admin/aptitude', require('./routes/adminAptitude'));
app.use('/api/admin/team-moderation', require('./routes/adminTeamModeration'));
app.use('/api/admin/team-hunt', require('./routes/adminTeamModeration'));
app.use('/api/admin/study-groups', require('./routes/adminStudyGroups'));
app.use('/api/question-bank', require('./routes/questionBank'));
app.use('/api/me', require('./routes/me'));
app.use('/api/mentor-community', require('./routes/mentorCommunity'));
app.use('/api/ai-paths', require('./routes/aiPaths'));
app.use('/api/institutions', require('./routes/institutions'));
app.use('/api/essays', require('./routes/essays'));
app.use('/api/essay-bank', require('./routes/essayBank'));
app.use('/api/essay-templates', require('./routes/essayTemplates'));
app.use('/api/scholarships/savings-goal', require('./routes/savingsGoals'));
app.use('/api/scholarship-coach', require('./routes/scholarshipCoach'));
app.use('/api/awardee-stories', require('./routes/awardeeStories'));
app.use('/api/admin/scholarships', require('./routes/scholarshipAdmin'));
app.use('/api/scholarship-buddies', require('./routes/scholarshipBuddies'));
app.use('/api/institutions/:institutionId/scholarships', require('./routes/institutionScholarships'));
app.use('/api/compliance-checks', require('./routes/complianceChecks'));
app.use('/api/disputes', disputeRoutes);
app.use('/api/platform-referrals', platformReferralRoutes);
app.use('/api/alt-funding-resources', require('./routes/altFunding'));
app.use('/api/admin/alt-funding-resources', require('./routes/adminAltFunding'));
app.use('/api/scholarships', require('./routes/providerFeedback'));
app.use('/api/subscriptions', require('./routes/subscriptions'));
app.use('/api/push', require('./routes/push'));
app.use('/api/admin/mentors-overview', adminMentorsOverviewRoutes);
app.use('/api/room-bookings', roomBookingsRoutes);
app.use('/api/room-agreements', roomAgreementsRoutes);
app.use('/api/room-rental-chats', roomRentalChatsRoutes);
app.use('/api/roommates/safety', require('./routes/roommateSafety'));
app.use('/api/roommates/verification', require('./routes/roommateVerification'));
app.use('/api/roommates/chat', require('./routes/roommateChat'));
app.use('/api/roommates/groups', require('./routes/roommateGroups'));
app.use('/api/roommates/suggestions', roommateSuggestionsRoutes);
app.use('/api/roommates', roommatesRoutes);
app.use('/api/admin/roommates', require('./routes/roommateAdmin'));
app.use('/api/room-rental-reviews', roomRentalReviewsRoutes);
app.use('/api/site-content', require('./routes/siteContent'));
app.use('/api/admin/site-content', require('./routes/adminSiteContent'));
app.use('/api/admin/alumni-registry', require('./routes/adminAlumniRegistry'));
app.use('/api/search-alerts', require('./routes/roomSearchAlerts'));
app.use('/api/hostels', require('./routes/hostels'));

// Socket.io connection handling with mandatory JWT/session authentication
const activeClassroomConnections = new Map(); // roomId -> Map<userId, socketId>
const roomChatHistory = new Map(); // roomId -> Array<Message>
const webrtcPeers = new Map(); // roomId -> Map<socketId, { socketId, userId, name, avatarUrl, isHost, micEnabled, camEnabled, screenSharing, handRaised }>
const onlineUsers = new Map(); // userId -> Set<socketId>
const ClassroomMessage = require('./models/ClassroomMessage');
app.set('onlineUsers', onlineUsers);

io.use(authenticateSocket);

io.on('connection', (socket) => {
  const verifiedUserId = socket.authUser.id;
  attachSocketRateLimiter(socket, 40, 10000);

  // Join personal notification/DM room automatically upon authenticated connection
  socket.join(`user:${verifiedUserId}`);

  // Track active socket presence cleanly
  let userSockets = onlineUsers.get(verifiedUserId);
  const wasOffline = !userSockets || userSockets.size === 0;
  if (!userSockets) {
    userSockets = new Set();
    onlineUsers.set(verifiedUserId, userSockets);
  }
  userSockets.add(socket.id);

  User.updateOne({ _id: verifiedUserId }, { $set: { lastActiveAt: new Date() } }).catch(() => {});

  if (wasOffline && socket.authUser?.privacySettings?.showOnlineStatus !== false) {
    socket.broadcast.emit('presence:update', { userId: verifiedUserId, isOnline: true });
  }

  // Verified Direct Message typing indicators (peer room only, checks block/participant access)
  const handleDmTyping = async (payload = {}, isTyping = true) => {
    try {
      const { conversationId, recipientId } = payload || {};
      let targetUserId = null;

      if (isValidObjectId(conversationId)) {
        const DirectMessage = require('./models/DirectMessage');
        const conv = await DirectMessage.findById(conversationId).select('participants').lean();
        if (!conv || !conv.participants.some((p) => p.toString() === verifiedUserId)) return;
        targetUserId = conv.participants.find((p) => p.toString() !== verifiedUserId)?.toString();
      } else if (isValidObjectId(recipientId) && recipientId !== verifiedUserId) {
        targetUserId = recipientId;
      }

      if (!targetUserId) return;
      io.to(`user:${targetUserId}`).emit(isTyping ? 'typing:start' : 'typing:stop', {
        conversationId: conversationId || null,
        userId: verifiedUserId
      });
    } catch {
      // Non-fatal typing indicator error
    }
  };

  socket.on('typing:start', (payload) => handleDmTyping(payload, true));
  socket.on('typing:stop', (payload) => handleDmTyping(payload, false));
  socket.on('dm_typing', (payload) => handleDmTyping(payload, true));
  socket.on('dm_stop_typing', (payload) => handleDmTyping(payload, false));

  socket.on('join_classroom', async (payload = {}) => {
    try {
      const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
      if (!isValidObjectId(classroomId)) {
        return socket.emit('socket_error', { message: 'Invalid classroom identifier' });
      }

      const classroom = await VirtualClassroom.findById(classroomId).select('host_id co_hosts room_settings status waitingRoomEnabled');
      if (!classroom) {
        return socket.emit('socket_error', { message: 'Classroom not found' });
      }
      if (classroom.status === 'cancelled') {
        return socket.emit('socket_error', { message: 'Classroom has been cancelled' });
      }

      const isHost = classroom.host_id?.toString() === verifiedUserId;
      const isCoHost = Array.isArray(classroom.co_hosts) && classroom.co_hosts.some((id) => id.toString() === verifiedUserId);
      const isAdmin = socket.authUser.role === 'admin';
      const participant = await ClassroomParticipant.findOne({
        classroom_id: classroomId,
        user_id: verifiedUserId
      }).lean();

      if (!isHost && !isCoHost && !isAdmin) {
        if (participant?.status === 'removed') {
          return socket.emit('socket_error', { message: 'You have been removed from this session by the host' });
        }
        if (participant?.status === 'waiting_admission' || participant?.status === 'rejected') {
          return socket.emit('socket_error', { message: 'Waiting for host admission before entering the live room' });
        }
        if (!participant || !['registered', 'attending'].includes(participant.status)) {
          return socket.emit('socket_error', { message: 'Unauthorized access to classroom room' });
        }
      }

      if (classroom.room_settings?.is_locked && !isHost && !isCoHost && !isAdmin && participant?.status !== 'attending') {
        return socket.emit('socket_error', { message: 'Classroom is locked by the host' });
      }

      let roomUsers = activeClassroomConnections.get(classroomId);
      if (!(roomUsers instanceof Map)) {
        roomUsers = new Map();
      }
      const existingSocketId = roomUsers.get(verifiedUserId);
      if (existingSocketId && existingSocketId !== socket.id && io.sockets.sockets.has(existingSocketId)) {
        socket.emit('already_connected');
        return;
      }
      roomUsers.set(verifiedUserId, socket.id);
      activeClassroomConnections.set(classroomId, roomUsers);

      if (!socket.joinedClassrooms) socket.joinedClassrooms = new Set();
      socket.joinedClassrooms.add(classroomId);
      socket.classroomId = classroomId;
      socket.join(`classroom_${classroomId}`);

      let history = roomChatHistory.get(classroomId);
      if (!Array.isArray(history) || history.length === 0) {
        const dbMsgs = await ClassroomMessage.find({ classroom_id: classroomId })
          .sort({ createdAt: -1 })
          .limit(100)
          .lean();
        history = dbMsgs.reverse().map((m) => ({
          id: m._id.toString(),
          sender: m.sender_name || 'Member',
          senderId: m.user_id?.toString(),
          text: m.content,
          timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isPrivate: false
        }));
        roomChatHistory.set(classroomId, history);
      }
      socket.emit('chat_history', history);

      socket.to(`classroom_${classroomId}`).emit('session:participant-joined', {
        classroomId,
        userId: verifiedUserId,
        name: socket.authUser.full_name || socket.authUser.username || 'Member',
        avatarUrl: socket.authUser.avatar_url || '',
        isHost: isHost || isCoHost
      });
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to join classroom' });
    }
  });

  socket.on('leave_classroom', (payload = {}) => {
    const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
    if (!isValidObjectId(classroomId)) return;
    socket.leave(`classroom_${classroomId}`);
    if (socket.joinedClassrooms) socket.joinedClassrooms.delete(classroomId);
    const roomUsers = activeClassroomConnections.get(classroomId);
    if (roomUsers instanceof Map && roomUsers.get(verifiedUserId) === socket.id) {
      roomUsers.delete(verifiedUserId);
      if (roomUsers.size === 0) activeClassroomConnections.delete(classroomId);
    }
  });

  socket.on('join_forum_thread', (threadId) => {
    if (!isValidObjectId(threadId)) return socket.emit('socket_error', { message: 'Invalid thread identifier' });
    socket.join(`forum_thread_${threadId}`);
  });

  socket.on('leave_forum_thread', (threadId) => {
    if (!isValidObjectId(threadId)) return;
    socket.leave(`forum_thread_${threadId}`);
  });

  socket.on('join_qa_question', (questionId) => {
    if (!isValidObjectId(questionId)) return socket.emit('socket_error', { message: 'Invalid question identifier' });
    socket.join(`qa_question_${questionId}`);
  });

  socket.on('leave_qa_question', (questionId) => {
    if (!isValidObjectId(questionId)) return;
    socket.leave(`qa_question_${questionId}`);
  });

  socket.on('join_community_post', (postId) => {
    if (!isValidObjectId(postId)) return socket.emit('socket_error', { message: 'Invalid post identifier' });
    socket.join(`community_post_${postId}`);
  });

  socket.on('leave_community_post', (postId) => {
    if (!isValidObjectId(postId)) return;
    socket.leave(`community_post_${postId}`);
  });

  socket.on('join_community_room', async (data) => {
    const communityId = typeof data === 'string' ? data : data?.communityId;
    if (!isValidObjectId(communityId)) {
      return socket.emit('socket_error', { message: 'Invalid community identifier' });
    }
    try {
      const Community = require('./models/Community');
      const CommunityMembership = require('./models/CommunityMembership');
      const comm = await Community.findById(communityId).select('visibility owner').lean();
      if (!comm) return socket.emit('socket_error', { message: 'Community not found' });

      const mem = await CommunityMembership.findOne({ community: communityId, user: verifiedUserId }).lean();
      if (mem?.status === 'banned') {
        return socket.emit('socket_error', { message: 'Access denied to community room' });
      }
      const isOwner = comm.owner?.toString() === verifiedUserId;
      const isActiveMember = mem && mem.status === 'active';
      if (comm.visibility !== 'public' && !isOwner && !isActiveMember && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Join this community before connecting to live updates' });
      }
      socket.join(`community_${communityId}`);
    } catch {
      socket.emit('socket_error', { message: 'Failed to verify community membership' });
    }
  });

  socket.on('leave_community_room', (communityId) => {
    if (!isValidObjectId(communityId)) return;
    socket.leave(`community_${communityId}`);
  });

  socket.on('join_group_room', async (data) => {
    const groupId = typeof data === 'string' ? data : data?.groupId;
    if (!isValidObjectId(groupId)) {
      return socket.emit('socket_error', { message: 'Invalid study group identifier' });
    }

    try {
      const group = await StudyGroup.findById(groupId);
      if (!group) {
        return socket.emit('socket_error', { message: 'Study group not found' });
      }
      const isOwner = group.owner_id?.toString() === verifiedUserId;
      const isActiveMember = Array.isArray(group.memberships) &&
        group.memberships.some((m) => m.user?.toString() === verifiedUserId && m.status === 'active');

      if (!isOwner && !isActiveMember && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Unauthorized access to study group' });
      }

      socket.join(`group_${groupId}`);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to verify study group membership' });
    }
  });

  socket.on('leave_group_room', (groupId) => {
    if (!isValidObjectId(groupId)) return;
    socket.leave(`group_${groupId}`);
  });

  socket.on('group_typing', (payload = {}) => {
    const { groupId } = payload || {};
    if (!isValidObjectId(groupId) || !socket.rooms.has(`group_${groupId}`)) return;
    const displayName = socket.authUser.username || socket.authUser.full_name || 'Member';
    socket.to(`group_${groupId}`).emit('group_typing', { username: displayName });
  });

  socket.on('group_stop_typing', (payload = {}) => {
    const { groupId } = payload || {};
    if (!isValidObjectId(groupId) || !socket.rooms.has(`group_${groupId}`)) return;
    const displayName = socket.authUser.username || socket.authUser.full_name || 'Member';
    socket.to(`group_${groupId}`).emit('group_stop_typing', { username: displayName });
  });

  socket.on('join_user_room', (requestedUserId) => {
    if (requestedUserId && String(requestedUserId) !== verifiedUserId) {
      return socket.emit('socket_error', { message: 'Unauthorized private user room join' });
    }
    socket.join(`user:${verifiedUserId}`);
  });

  socket.on('join_recruiter_room', (requestedUserId) => {
    if (socket.authUser.role !== 'recruiter' && socket.authUser.role !== 'admin') {
      return socket.emit('socket_error', { message: 'Recruiter role required' });
    }
    if (requestedUserId && String(requestedUserId) !== verifiedUserId && socket.authUser.role !== 'admin') {
      return socket.emit('socket_error', { message: 'Unauthorized recruiter room join' });
    }
    const targetId = (requestedUserId && socket.authUser.role === 'admin') ? String(requestedUserId) : verifiedUserId;
    socket.join(`recruiter:${targetId}`);
  });

  socket.on('join_roommate_chat', async (connectionId) => {
    if (!isValidObjectId(connectionId)) {
      return socket.emit('socket_error', { message: 'Invalid roommate connection identifier' });
    }
    try {
      const conn = await RoommateConnection.findById(connectionId);
      if (!conn || conn.status !== 'Accepted') {
        return socket.emit('socket_error', { message: 'Roommate connection not found or not accepted' });
      }
      const isParticipant =
        conn.requester?.toString() === verifiedUserId || conn.recipient?.toString() === verifiedUserId;
      if (!isParticipant) {
        return socket.emit('socket_error', { message: 'Unauthorized access to roommate chat' });
      }
      socket.join(`roommate_chat_${connectionId}`);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to verify roommate chat membership' });
    }
  });

  socket.on('leave_roommate_chat', (connectionId) => {
    if (!isValidObjectId(connectionId)) return;
    socket.leave(`roommate_chat_${connectionId}`);
  });

  socket.on('join_roommate_group_chat', async (groupId) => {
    if (!isValidObjectId(groupId)) {
      return socket.emit('socket_error', { message: 'Invalid roommate group identifier' });
    }
    try {
      const group = await RoommateGroup.findById(groupId);
      if (!group) {
        return socket.emit('socket_error', { message: 'Roommate group not found' });
      }
      const isMember =
        group.admin?.toString() === verifiedUserId ||
        (Array.isArray(group.members) && group.members.some((m) => m.toString() === verifiedUserId));
      if (!isMember) {
        return socket.emit('socket_error', { message: 'Unauthorized access to roommate group chat' });
      }
      socket.join(`roommate_group_chat_${groupId}`);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to verify roommate group membership' });
    }
  });

  socket.on('leave_roommate_group_chat', (groupId) => {
    if (!isValidObjectId(groupId)) return;
    socket.leave(`roommate_group_chat_${groupId}`);
  });

  socket.on('join_brainstorm_session', async (sessionId) => {
    if (!isValidObjectId(sessionId)) {
      return socket.emit('socket_error', { message: 'Invalid brainstorm session identifier' });
    }
    try {
      const session = await BrainstormSession.findById(sessionId);
      if (!session) {
        return socket.emit('socket_error', { message: 'Brainstorm session not found' });
      }
      const isParticipant =
        session.creator?.toString() === verifiedUserId ||
        (Array.isArray(session.participants) && session.participants.some((p) => p.toString() === verifiedUserId));
      if (!isParticipant && session.status !== 'open') {
        return socket.emit('socket_error', { message: 'Unauthorized access to brainstorm session' });
      }
      socket.join(`brainstorm_${sessionId}`);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to verify brainstorm session access' });
    }
  });

  socket.on('leave_brainstorm_session', (sessionId) => {
    if (!isValidObjectId(sessionId)) return;
    socket.leave(`brainstorm_${sessionId}`);
  });

  // Attach domain Socket.io handlers (each derives identity from socket.authUser)
  require('./sockets/liveSessions')(io, socket);
  require('./sockets/gdLiveSessions')(io, socket);
  require('./sockets/teamChat')(io, socket);
  require('./sockets/skillCircleChat')(io, socket);

  socket.on('send_chat_message', async (payload = {}) => {
    try {
      const roomId = payload?.roomId;
      const rawText = payload?.message?.text;
      const isPrivate = Boolean(payload?.message?.isPrivate);

      if (!isValidObjectId(roomId) || !socket.rooms.has(`classroom_${roomId}`)) {
        return socket.emit('socket_error', { message: 'Join the classroom before sending chat messages' });
      }
      if (!isNonEmptyString(rawText, 2000)) {
        return socket.emit('socket_error', { message: 'Message text is invalid or too long' });
      }

      const classroom = await VirtualClassroom.findById(roomId).select('host_id co_hosts room_settings');
      if (!classroom) {
        return socket.emit('socket_error', { message: 'Classroom not found' });
      }

      const isHost = classroom.host_id?.toString() === verifiedUserId;
      const isCoHost = Array.isArray(classroom.co_hosts) && classroom.co_hosts.some((id) => id.toString() === verifiedUserId);
      const isPrivileged = isHost || isCoHost || socket.authUser.role === 'admin';
      const settings = classroom.room_settings || {};
      const chatMode = settings.chat_mode || ((settings.chat_enabled === false || settings.allow_chat === false) ? 'disabled' : 'everyone');

      if (!isPrivileged) {
        if (chatMode === 'disabled' || settings.chat_enabled === false || settings.allow_chat === false) {
          return socket.emit('socket_error', { message: 'Chat is disabled for participants' });
        }
        if (chatMode === 'hosts_only' && !isPrivate) {
          return socket.emit('socket_error', { message: 'Only direct messages to host are allowed' });
        }
      }

      if (isPrivate && !isPrivileged) {
        const safeMsg = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          sender: socket.authUser.full_name || socket.authUser.username || 'Member',
          senderId: verifiedUserId,
          text: rawText.trim(),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isPrivate: true
        };
        const roomUsers = activeClassroomConnections.get(roomId);
        const recipientSocketIds = new Set([socket.id]);
        if (roomUsers instanceof Map) {
          const hostSocketId = classroom.host_id ? roomUsers.get(classroom.host_id.toString()) : null;
          if (hostSocketId) recipientSocketIds.add(hostSocketId);
          (classroom.co_hosts || []).forEach((id) => {
            const coSocketId = roomUsers.get(id.toString());
            if (coSocketId) recipientSocketIds.add(coSocketId);
          });
        }
        recipientSocketIds.forEach((sid) => {
          io.to(sid).emit('chat_message_received', safeMsg);
          io.to(sid).emit('session:chat-message', safeMsg);
        });
      } else {
        const saved = await ClassroomMessage.create({
          classroom_id: roomId,
          user_id: verifiedUserId,
          sender_name: socket.authUser.full_name || socket.authUser.username || 'Member',
          content: rawText.trim()
        });
        const safeMsg = {
          id: saved._id.toString(),
          sender: saved.sender_name,
          senderId: verifiedUserId,
          text: saved.content,
          timestamp: new Date(saved.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isPrivate: false
        };
        const history = roomChatHistory.get(roomId) || [];
        history.push(safeMsg);
        if (history.length > 200) history.shift();
        roomChatHistory.set(roomId, history);
        io.to(`classroom_${roomId}`).emit('chat_message_received', safeMsg);
        io.to(`classroom_${roomId}`).emit('session:chat-message', safeMsg);
      }
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to deliver message' });
    }
  });

  socket.on('delete_chat_message', async (payload = {}) => {
    try {
      const { roomId, messageId } = payload || {};
      if (!isValidObjectId(roomId) || !isNonEmptyString(String(messageId || ''), 64) || !socket.rooms.has(`classroom_${roomId}`)) {
        return;
      }
      const classroom = await VirtualClassroom.findById(roomId).select('host_id co_hosts');
      if (!classroom) return;

      const isHost = classroom.host_id?.toString() === verifiedUserId;
      const isCoHost = Array.isArray(classroom.co_hosts) && classroom.co_hosts.some((id) => id.toString() === verifiedUserId);
      const history = roomChatHistory.get(roomId) || [];
      const targetMsg = history.find((m) => m.id === messageId);
      const isOwner = targetMsg && targetMsg.senderId === verifiedUserId;

      if (!isHost && !isCoHost && !isOwner && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Not authorized to delete this message' });
      }

      if (targetMsg) {
        roomChatHistory.set(roomId, history.filter((m) => m.id !== messageId));
      }
      if (isValidObjectId(String(messageId))) {
        ClassroomMessage.deleteOne({ _id: messageId, classroom_id: roomId }).catch(() => {});
      }
      io.to(`classroom_${roomId}`).emit('chat_message_deleted', messageId);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to delete message' });
    }
  });

  socket.on('update_chat_mode', async (payload = {}) => {
    try {
      const { classroomId, mode } = payload || {};
      if (!isValidObjectId(classroomId) || !['everyone', 'hosts_only', 'disabled'].includes(mode)) {
        return socket.emit('socket_error', { message: 'Invalid chat mode update' });
      }
      const classroom = await VirtualClassroom.findById(classroomId);
      if (!classroom) return;
      const isHost = classroom.host_id?.toString() === verifiedUserId;
      const isCoHost = Array.isArray(classroom.co_hosts) && classroom.co_hosts.some((id) => id.toString() === verifiedUserId);
      if (!isHost && !isCoHost && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Host permission required' });
      }
      classroom.room_settings = {
        ...(classroom.room_settings?.toObject ? classroom.room_settings.toObject() : classroom.room_settings),
        chat_mode: mode,
        chat_enabled: mode !== 'disabled',
        allow_chat: mode !== 'disabled'
      };
      await classroom.save();
      io.to(`classroom_${classroomId}`).emit('chat_permissions_changed', mode);
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to update chat permissions' });
    }
  });

  socket.on('end_classroom_session', async (payload = {}) => {
    try {
      const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
      if (!isValidObjectId(classroomId)) return;
      const classroom = await VirtualClassroom.findById(classroomId);
      if (!classroom) return;
      const isHost = classroom.host_id?.toString() === verifiedUserId;
      if (!isHost && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Only the host can end this session' });
      }
      classroom.status = 'completed';
      classroom.endedAt = new Date();
      await classroom.save();
      io.to(`classroom_${classroomId}`).emit('session_ended', { classroomId });
      io.to(`classroom_${classroomId}`).emit('session:ended', { classroomId });
    } catch (err) {
      socket.emit('socket_error', { message: 'Failed to end session' });
    }
  });

  // --- Phase 3: Native WebRTC Signaling & Real-Time Classroom Events ---
  const leaveClassroomPeer = (classroomId) => {
    const roomPeers = webrtcPeers.get(classroomId);
    if (roomPeers instanceof Map && roomPeers.has(socket.id)) {
      roomPeers.delete(socket.id);
      if (roomPeers.size === 0) webrtcPeers.delete(classroomId);
      socket.to(`classroom_${classroomId}`).emit('webrtc:peer-left', {
        classroomId,
        socketId: socket.id,
        userId: verifiedUserId
      });
    }
    const roomUsers = activeClassroomConnections.get(classroomId);
    if (roomUsers instanceof Map && roomUsers.get(verifiedUserId) === socket.id) {
      roomUsers.delete(verifiedUserId);
      if (roomUsers.size === 0) activeClassroomConnections.delete(classroomId);
    }
    socket.to(`classroom_${classroomId}`).emit('session:participant-left', {
      classroomId,
      userId: verifiedUserId
    });
    socket.leave(`classroom_${classroomId}`);
    socket.joinedClassrooms?.delete(classroomId);
  };

  socket.on('leave_classroom', (payload = {}) => {
    const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
    if (!isValidObjectId(classroomId)) return;
    leaveClassroomPeer(classroomId);
  });

  socket.on('webrtc:join', async (payload = {}) => {
    try {
      const { classroomId, micEnabled = false, camEnabled = false } = payload || {};
      if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) {
        return socket.emit('socket_error', { message: 'Join classroom room before negotiating WebRTC media' });
      }
      const classroom = await VirtualClassroom.findById(classroomId).select('host_id co_hosts').lean();
      if (!classroom) return;
      const isHost = classroom.host_id?.toString() === verifiedUserId || (classroom.co_hosts || []).some((id) => id.toString() === verifiedUserId);

      let roomPeers = webrtcPeers.get(classroomId);
      if (!(roomPeers instanceof Map)) {
        roomPeers = new Map();
        webrtcPeers.set(classroomId, roomPeers);
      }

      const existingPeers = Array.from(roomPeers.values()).filter((p) => p.socketId !== socket.id);
      const selfPeer = {
        socketId: socket.id,
        userId: verifiedUserId,
        name: socket.authUser.full_name || socket.authUser.username || 'Member',
        avatarUrl: socket.authUser.avatar_url || '',
        isHost,
        micEnabled: Boolean(micEnabled),
        camEnabled: Boolean(camEnabled),
        screenSharing: false,
        handRaised: false
      };
      roomPeers.set(socket.id, selfPeer);

      socket.emit('webrtc:peers', { classroomId, peers: existingPeers });
      socket.to(`classroom_${classroomId}`).emit('webrtc:peer-joined', { classroomId, peer: selfPeer });
    } catch {
      socket.emit('socket_error', { message: 'Failed to join WebRTC peer mesh' });
    }
  });

  socket.on('webrtc:leave', (payload = {}) => {
    const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
    if (!isValidObjectId(classroomId)) return;
    const roomPeers = webrtcPeers.get(classroomId);
    if (roomPeers instanceof Map && roomPeers.has(socket.id)) {
      roomPeers.delete(socket.id);
      if (roomPeers.size === 0) webrtcPeers.delete(classroomId);
      socket.to(`classroom_${classroomId}`).emit('webrtc:peer-left', {
        classroomId,
        socketId: socket.id,
        userId: verifiedUserId
      });
    }
  });

  const relayWebRTCSignal = (eventName, payload = {}) => {
    const { classroomId, targetSocketId } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`) || !targetSocketId) return;
    const roomPeers = webrtcPeers.get(classroomId);
    if (!(roomPeers instanceof Map) || !roomPeers.has(targetSocketId) || !roomPeers.has(socket.id)) return;
    io.to(targetSocketId).emit(eventName, {
      ...payload,
      classroomId,
      fromSocketId: socket.id,
      fromUserId: verifiedUserId
    });
  };

  socket.on('webrtc:offer', (payload) => relayWebRTCSignal('webrtc:offer', payload));
  socket.on('webrtc:answer', (payload) => relayWebRTCSignal('webrtc:answer', payload));
  socket.on('webrtc:ice-candidate', (payload) => relayWebRTCSignal('webrtc:ice-candidate', payload));

  socket.on('webrtc:media-state', (payload = {}) => {
    const { classroomId, micEnabled, camEnabled, screenSharing } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    const roomPeers = webrtcPeers.get(classroomId);
    const peer = roomPeers instanceof Map ? roomPeers.get(socket.id) : null;
    if (peer) {
      if (typeof micEnabled === 'boolean') peer.micEnabled = micEnabled;
      if (typeof camEnabled === 'boolean') peer.camEnabled = camEnabled;
      if (typeof screenSharing === 'boolean') peer.screenSharing = screenSharing;
      roomPeers.set(socket.id, peer);
    }
    io.to(`classroom_${classroomId}`).emit('webrtc:media-state', {
      classroomId,
      socketId: socket.id,
      userId: verifiedUserId,
      micEnabled: peer?.micEnabled ?? micEnabled,
      camEnabled: peer?.camEnabled ?? camEnabled,
      screenSharing: peer?.screenSharing ?? screenSharing
    });
  });

  socket.on('session:raise-hand', async (payload = {}) => {
    try {
      const { classroomId, raised } = payload || {};
      if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
      const flag = Boolean(raised);
      await ClassroomParticipant.updateOne(
        { classroom_id: classroomId, user_id: verifiedUserId },
        { $set: { hand_raised: flag } }
      );
      const roomPeers = webrtcPeers.get(classroomId);
      const peer = roomPeers instanceof Map ? roomPeers.get(socket.id) : null;
      if (peer) {
        peer.handRaised = flag;
        roomPeers.set(socket.id, peer);
      }
      io.to(`classroom_${classroomId}`).emit('session:hand-updated', {
        classroomId,
        userId: verifiedUserId,
        socketId: socket.id,
        name: socket.authUser.full_name || socket.authUser.username || 'Member',
        handRaised: flag
      });
    } catch {
      // Non-fatal
    }
  });

  socket.on('session:reaction', async (payload = {}) => {
    const { classroomId, emoji } = payload || {};
    const allowed = ['👍', '👏', '🎉', '❤️', '😂', '❓', '✋', '🔥'];
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`) || !allowed.includes(emoji)) return;
    const classroom = await VirtualClassroom.findById(classroomId).select('room_settings').lean().catch(() => null);
    if (classroom?.room_settings?.allow_reactions === false) return;
    io.to(`classroom_${classroomId}`).emit('session:reaction', {
      classroomId,
      userId: verifiedUserId,
      name: socket.authUser.full_name || socket.authUser.username || 'Member',
      emoji,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    });
  });

  socket.on('session:screen-share-started', (payload = {}) => {
    const { classroomId } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    io.to(`classroom_${classroomId}`).emit('session:screen-share-started', {
      classroomId,
      userId: verifiedUserId,
      socketId: socket.id,
      name: socket.authUser.full_name || socket.authUser.username || 'Member'
    });
  });

  socket.on('session:screen-share-stopped', (payload = {}) => {
    const { classroomId } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    io.to(`classroom_${classroomId}`).emit('session:screen-share-stopped', {
      classroomId,
      userId: verifiedUserId,
      socketId: socket.id
    });
  });

  socket.on('session:whiteboard-stroke', (payload = {}) => {
    const { classroomId, stroke } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`) || !stroke || typeof stroke !== 'object') return;
    socket.to(`classroom_${classroomId}`).emit('session:whiteboard-stroke', {
      classroomId,
      stroke,
      authorId: verifiedUserId
    });
  });

  socket.on('session:whiteboard-clear', (payload = {}) => {
    const { classroomId } = payload || {};
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    io.to(`classroom_${classroomId}`).emit('session:whiteboard-clear', {
      classroomId,
      clearedBy: verifiedUserId
    });
  });

  socket.on('participant_joined', (data = {}) => {
    const classroomId = data?.classroomId;
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    io.to(`classroom_${classroomId}`).emit('host_activity_log', {
      action: 'join',
      participant: socket.authUser.full_name || socket.authUser.username || verifiedUserId,
      userId: verifiedUserId,
      timestamp: new Date()
    });
  });

  socket.on('participant_left', (data = {}) => {
    const classroomId = data?.classroomId;
    if (!isValidObjectId(classroomId) || !socket.rooms.has(`classroom_${classroomId}`)) return;
    io.to(`classroom_${classroomId}`).emit('host_activity_log', {
      action: 'leave',
      participant: socket.authUser.full_name || socket.authUser.username || verifiedUserId,
      userId: verifiedUserId,
      timestamp: new Date()
    });
  });

  socket.on('disconnect', () => {
    const socketsSet = onlineUsers.get(verifiedUserId);
    if (socketsSet) {
      socketsSet.delete(socket.id);
      if (socketsSet.size === 0) {
        onlineUsers.delete(verifiedUserId);
        User.updateOne({ _id: verifiedUserId }, { $set: { lastActiveAt: new Date() } }).catch(() => {});
        if (socket.authUser?.privacySettings?.showOnlineStatus !== false) {
          socket.broadcast.emit('presence:update', { userId: verifiedUserId, isOnline: false });
        }
      }
    }

    if (socket.joinedClassrooms) {
      for (const cId of Array.from(socket.joinedClassrooms)) {
        leaveClassroomPeer(cId);
      }
      socket.joinedClassrooms.clear();
    }
  });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist')));
  app.get(/(.*)/, (req, res) => {
    res.sendFile(path.resolve(__dirname, '../dist', 'index.html'));
  });
}

// Global Error Handler (Item 6 & 7)
app.use((err, req, res, next) => {
  // Determine if it's a client error or internal server error
  const statusCode = err.statusCode || 500;
  
  if (statusCode >= 500) {
    logger.error(`${err.message} - ${req.originalUrl} - ${req.method} - ${req.ip}`, { stack: err.stack });
  } else {
    logger.warn(`${err.message} - ${req.originalUrl} - ${req.method} - ${req.ip}`);
  }
  
  if (process.env.NODE_ENV === 'production') {
    res.status(statusCode).json({ message: statusCode >= 500 ? 'Internal Server Error' : err.message });
  } else {
    res.status(statusCode).json({ message: err.message, stack: err.stack });
  }
});

const PORT = Number(process.env.PORT) || 5000;

const serverInstance = server.listen(PORT, () => {
  logger.info(`Server started on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
});

// Align HTTP keep-alive timeouts above common reverse proxy defaults (Render/ALB = 60s)
serverInstance.keepAliveTimeout = 65000;
serverInstance.headersTimeout = 66000;

// Graceful Shutdown Logic
const { stopAnnouncementCron } = require('./jobs/announcementCron');
const shutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info(`Received ${signal || 'shutdown'} signal, draining HTTP and Socket.IO connections...`);
  try {
    stopAnnouncementCron();
  } catch {
    // ignore
  }
  try {
    io.close();
  } catch (ioErr) {
    logger.warn('Socket.IO close warning during shutdown', { error: ioErr.message });
  }
  serverInstance.close(async () => {
    logger.info('Closed out remaining HTTP connections.');
    try {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed.');
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', err);
      process.exit(1);
    }
  });

  // Force close if graceful drain exceeds 10s
  setTimeout(() => {
    logger.error('Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);



module.exports = app;




