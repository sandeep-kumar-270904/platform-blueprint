const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Note = require('../models/Note');
const Event = require('../models/Event');
const Job = require('../models/Job');
require('../models/College');
require('../models/Community');
require('../models/StudyGroup');
const dashboardRoutes = require('../routes/dashboard');
const eventsRoutes = require('../routes/events');
const opportunitiesRoutes = require('../routes/opportunities');
const { createHealthHandlers } = require('../config/health');
const { dashboardCache, notifyDashboardUpdate } = require('../services/dashboardCache');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  dashboardCache.flushAll();
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

describe('Phase 10F Performance, Caching Isolation & Concurrent Request Latency', () => {
  test('dashboardCache isolates per-user cached summaries and invalidates via user_${id} socket room', async () => {
    const userA = await User.create({
      email: 'perf.a@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Perf User A',
      role: 'student',
    });
    const userB = await User.create({
      email: 'perf.b@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Perf User B',
      role: 'student',
    });

    await Note.create([
      { user_id: userA._id, title: 'Note A1', subject: 'CS', fileUrl: 'https://example.com/a1.pdf', fileName: 'a1.pdf' },
      { user_id: userA._id, title: 'Note A2', subject: 'CS', fileUrl: 'https://example.com/a2.pdf', fileName: 'a2.pdf' },
      { user_id: userB._id, title: 'Note B1', subject: 'CS', fileUrl: 'https://example.com/b1.pdf', fileName: 'b1.pdf' },
    ]);

    const app = express();
    app.use('/api/dashboard', dashboardRoutes);

    const tokA = jwt.sign({ id: userA._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const tokB = jwt.sign({ id: userB._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    const resA = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${tokA}`);
    const resB = await request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${tokB}`);

    expect(resA.statusCode).toBe(200);
    expect(resB.statusCode).toBe(200);
    expect(resA.body.stats.notesCount).toBe(2);
    expect(resB.body.stats.notesCount).toBe(1);

    const emittedRooms = [];
    const mockReq = {
      io: {
        to: (room) => {
          emittedRooms.push(room);
          return { emit: jest.fn() };
        },
      },
    };
    notifyDashboardUpdate(mockReq, userA._id);
    expect(emittedRooms).toEqual([`user_${userA._id.toString()}`]);
    expect(dashboardCache.get(`dashboard_summary_${userA._id.toString()}`)).toBeUndefined();
    expect(dashboardCache.get(`dashboard_summary_${userB._id.toString()}`)).toBeDefined();
  });

  test('representative API endpoints handle 25 concurrent burst requests cleanly within bounded latency', async () => {
    const host = await User.create({
      email: 'perf.host@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Perf Host',
      role: 'student',
    });

    await Event.create({
      title: 'Scale Check Seminar',
      description: 'Benchmark event',
      eventType: 'seminar',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 90000000),
      startTime: '14:00',
      endTime: '15:00',
      venue: 'Auditorium',
      hostedBy: host._id,
      hostName: 'Perf Host',
      status: 'approved',
    });

    await Job.create({
      title: 'Performance Engineer Intern',
      company: { name: 'FastCo' },
      description: 'Optimization role',
      jobType: 'internship',
      workMode: 'remote',
      location: 'Remote',
      status: 'published',
    });

    const { handleReadinessProbe } = createHealthHandlers({
      getIsShuttingDown: () => false,
      connection: mongoose.connection,
    });

    const app = express();
    app.get('/api/ready', handleReadinessProbe);
    app.use('/api/events', eventsRoutes);
    app.use('/api/opportunities', opportunitiesRoutes);

    const timingsMs = [];
    const runOne = async (pathUrl) => {
      const start = performance.now();
      const res = await request(app).get(pathUrl);
      timingsMs.push(performance.now() - start);
      return res;
    };

    const urls = Array.from({ length: 25 }, (_, i) =>
      i % 3 === 0 ? '/api/ready' : i % 3 === 1 ? '/api/events?limit=20' : '/api/opportunities?limit=12'
    );

    const results = await Promise.all(urls.map(runOne));
    const non200 = results.filter((r) => r.statusCode !== 200).map((r) => ({ url: r.req?.path, status: r.statusCode, body: r.body }));
    if (non200.length > 0) {
      throw new Error(`Unexpected non-200: ${JSON.stringify(non200.slice(0, 3))}`);
    }
    expect(results.every((r) => r.statusCode === 200)).toBe(true);

    const p50 = percentile(timingsMs, 50);
    const p95 = percentile(timingsMs, 95);
    console.log(`[Phase 10F Benchmark] 25 concurrent requests -> P50=${p50}ms, P95=${p95}ms`);
    expect(p95).toBeLessThan(2000);
  });
});
