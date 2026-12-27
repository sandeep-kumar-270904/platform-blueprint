const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const NewsArticle = require('../models/NewsArticle');
const NewsComment = require('../models/NewsComment');

const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') next();
  else res.status(403).json({ message: 'Admin only' });
};

router.get('/analytics', authMiddleware, isAdmin, async (req, res) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const mostReadCategories = await NewsArticle.aggregate([
      { $match: { publishedAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: '$category', totalViews: { $sum: '$viewCount' } } },
      { $sort: { totalViews: -1 } }
    ]);

    const bestSources = await NewsArticle.aggregate([
      { $match: { publishedAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: '$sourceName', totalEngagement: { $sum: { $add: ['$viewCount', '$saveCount', '$shareCount'] } } } },
      { $sort: { totalEngagement: -1 } }
    ]);

    const commentVolume = await NewsComment.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);

    res.json({ mostReadCategories, bestSources, commentVolume });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/quota', authMiddleware, isAdmin, async (req, res) => {
  try {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const NewsIngestionLog = require('../models/NewsIngestionLog');
    const [ingestedToday, runsToday] = await Promise.all([
      NewsArticle.countDocuments({ createdAt: { $gte: startOfDay } }),
      NewsIngestionLog.countDocuments({ createdAt: { $gte: startOfDay } })
    ]);

    const newsApiConfigured = Boolean(process.env.NEWS_API_KEY && !process.env.NEWS_API_KEY.startsWith('mock_'));

    res.json({
      service: 'NewsAPI & RSS Ingestion',
      configured: newsApiConfigured,
      dailyLimit: newsApiConfigured ? 100 : null,
      runsToday,
      ingestedToday,
      telemetryAvailable: newsApiConfigured,
      note: newsApiConfigured
        ? 'Tracked via local daily ingestion logs (NewsAPI developer tier does not expose exact remote quota headers).'
        : 'NEWS_API_KEY is not configured; only public RSS sources are active.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
