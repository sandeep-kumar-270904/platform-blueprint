const AIUsageRecord = require('../../models/AIUsageRecord');
const GeminiUsage = require('../../models/GeminiUsage');

const FEATURE_DAILY_LIMITS = {
  assistant_chat: 40,
  topic_explainer: 30,
  notes_summarizer: 30,
  pdf_summarizer: 20,
  quiz_generator: 20,
  flashcard_generator: 20,
  question_answering: 40,
  study_plan_generator: 15,
  revision_assistant: 25,
  interview_prep: 25,
  resume_feedback: 15,
  job_analyzer: 25,
  message_drafter: 30,
  code_explainer: 30,
  programming_practice: 25,
  document_analysis: 20,
};

async function checkUsageLimits(userId, feature = 'assistant_chat', dailyLimitOverride = null) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const oneMinuteAgo = new Date(Date.now() - 60 * 1000);

  const [todayTotalCount, todayFeatureCount, recentBurstCount] = await Promise.all([
    AIUsageRecord.countDocuments({
      userId,
      createdAt: { $gte: startOfDay },
      status: { $in: ['success', 'failed'] },
    }),
    AIUsageRecord.countDocuments({
      userId,
      feature,
      createdAt: { $gte: startOfDay },
      status: { $in: ['success', 'failed'] },
    }),
    AIUsageRecord.countDocuments({
      userId,
      createdAt: { $gte: oneMinuteAgo },
    }),
  ]);

  if (recentBurstCount >= 12) {
    const err = new Error('Too many AI requests in a short window. Please wait a minute before trying again.');
    err.statusCode = 429;
    err.code = 'AI_BURST_LIMIT';
    throw err;
  }

  const featureLimit = FEATURE_DAILY_LIMITS[feature] || 30;
  const effectiveDailyLimit = Math.max(1, Number(dailyLimitOverride) || 40);

  if (todayTotalCount >= effectiveDailyLimit) {
    const err = new Error(`Daily AI workspace limit reached (${effectiveDailyLimit} requests/day). Try again tomorrow or adjust limits in Admin Settings.`);
    err.statusCode = 429;
    err.code = 'AI_DAILY_LIMIT';
    throw err;
  }

  if (todayFeatureCount >= featureLimit) {
    const err = new Error(`Daily limit reached for ${feature.replace(/_/g, ' ')} (${featureLimit}/day).`);
    err.statusCode = 429;
    err.code = 'AI_FEATURE_LIMIT';
    throw err;
  }

  return {
    todayTotalCount,
    todayFeatureCount,
    effectiveDailyLimit,
    featureLimit,
  };
}

async function recordUsage({
  userId,
  provider = 'gemini',
  model = 'gemini-2.5-flash',
  feature = 'assistant_chat',
  keySource = 'env',
  status = 'success',
  tokenSource = 'estimated',
  promptTokens = 0,
  completionTokens = 0,
  totalTokens = 0,
  latencyMs = 0,
  errorCode = '',
}) {
  const dateStr = new Date().toISOString().split('T')[0];

  const record = await AIUsageRecord.create({
    userId,
    provider,
    model,
    feature,
    keySource,
    status,
    tokenSource,
    promptTokens,
    completionTokens,
    totalTokens,
    latencyMs,
    errorCode,
  });

  if (status === 'success') {
    await GeminiUsage.findOneAndUpdate(
      { userId, date: dateStr, feature },
      { $inc: { calls: 1 } },
      { upsert: true }
    ).catch(() => {});
  }

  return record;
}

async function getUserUsageSummary(userId, dailyLimit = 40) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [todayCalls, recentRecords, byFeature] = await Promise.all([
    AIUsageRecord.countDocuments({ userId, createdAt: { $gte: startOfDay }, status: 'success' }),
    AIUsageRecord.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    AIUsageRecord.aggregate([
      { $match: { userId: new (require('mongoose').Types.ObjectId)(userId), status: 'success' } },
      {
        $group: {
          _id: '$feature',
          calls: { $sum: 1 },
          reportedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'provider_reported'] }, '$totalTokens', 0] },
          },
          estimatedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'estimated'] }, '$totalTokens', 0] },
          },
        },
      },
      { $sort: { calls: -1 } },
    ]),
  ]);

  return {
    todayCalls,
    dailyLimit,
    remainingToday: Math.max(0, dailyLimit - todayCalls),
    byFeature,
    recentRecords,
    featureLimits: FEATURE_DAILY_LIMITS,
  };
}

async function getAdminUsageOverview(days = 7) {
  const windowDays = Math.min(90, Math.max(1, Number(days) || 7));
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const [
    totalRequests,
    totalRequestsAllTime,
    successRequests,
    failedRequests,
    unavailableRequests,
    rateLimitedRequests,
    byFeature,
    byModel,
    dailyTrend,
    topUsers,
    tokenTotalsAgg,
  ] = await Promise.all([
    AIUsageRecord.countDocuments({ createdAt: { $gte: since } }),
    AIUsageRecord.countDocuments({}),
    AIUsageRecord.countDocuments({ createdAt: { $gte: since }, status: 'success' }),
    AIUsageRecord.countDocuments({ createdAt: { $gte: since }, status: 'failed' }),
    AIUsageRecord.countDocuments({ createdAt: { $gte: since }, status: 'unavailable' }),
    AIUsageRecord.countDocuments({ createdAt: { $gte: since }, status: 'rate_limited' }),
    AIUsageRecord.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: '$feature',
          calls: { $sum: 1 },
          failed: { $sum: { $cond: [{ $ne: ['$status', 'success'] }, 1, 0] } },
          reportedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'provider_reported'] }, '$totalTokens', 0] },
          },
          estimatedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'estimated'] }, '$totalTokens', 0] },
          },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
      { $sort: { calls: -1 } },
    ]),
    AIUsageRecord.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { provider: '$provider', model: '$model' },
          calls: { $sum: 1 },
          failed: { $sum: { $cond: [{ $ne: ['$status', 'success'] }, 1, 0] } },
          reportedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'provider_reported'] }, '$totalTokens', 0] },
          },
          estimatedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'estimated'] }, '$totalTokens', 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
          provider: '$_id.provider',
          model: '$_id.model',
          calls: 1,
          failed: 1,
          reportedTokens: 1,
          estimatedTokens: 1,
        },
      },
      { $sort: { calls: -1 } },
    ]),
    AIUsageRecord.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          total: { $sum: 1 },
          success: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
          failed: { $sum: { $cond: [{ $in: ['$status', ['failed', 'unavailable']] }, 1, 0] } },
          rateLimited: { $sum: { $cond: [{ $eq: ['$status', 'rate_limited'] }, 1, 0] } },
        },
      },
      { $project: { _id: 0, date: '$_id', total: 1, success: 1, failed: 1, rateLimited: 1 } },
      { $sort: { date: 1 } },
    ]),
    AIUsageRecord.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: '$userId',
          calls: { $sum: 1 },
          failed: { $sum: { $cond: [{ $ne: ['$status', 'success'] }, 1, 0] } },
          reportedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'provider_reported'] }, '$totalTokens', 0] },
          },
          estimatedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'estimated'] }, '$totalTokens', 0] },
          },
          tokens: { $sum: '$totalTokens' },
        },
      },
      { $sort: { calls: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      {
        $project: {
          calls: 1,
          failed: 1,
          reportedTokens: 1,
          estimatedTokens: 1,
          tokens: 1,
          userName: { $ifNull: [{ $arrayElemAt: ['$user.full_name', 0] }, { $arrayElemAt: ['$user.username', 0] }] },
          department: { $ifNull: [{ $arrayElemAt: ['$user.department', 0] }, ''] },
        },
      },
    ]),
    AIUsageRecord.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          providerReportedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'provider_reported'] }, '$totalTokens', 0] },
          },
          estimatedTokens: {
            $sum: { $cond: [{ $eq: ['$tokenSource', 'estimated'] }, '$totalTokens', 0] },
          },
          totalTokens: { $sum: '$totalTokens' },
        },
      },
    ]),
  ]);

  const tokenAgg = tokenTotalsAgg[0] || {
    providerReportedTokens: 0,
    estimatedTokens: 0,
    totalTokens: 0,
  };

  return {
    windowDays,
    totalRequests,
    totalRequestsAllTime,
    successRequests,
    failedRequests: failedRequests + unavailableRequests,
    unavailableRequests,
    rateLimitedRequests,
    totalCalls7d: successRequests,
    failedCalls7d: failedRequests + unavailableRequests + rateLimitedRequests,
    dailyTrend,
    byFeature: byFeature.map((f) => ({
      ...f,
      avgLatencyMs: f.avgLatencyMs ? Math.round(f.avgLatencyMs) : 0,
    })),
    byModel,
    topUsers,
    featureLimits: FEATURE_DAILY_LIMITS,
    tokenSummary: {
      providerReportedTokens: tokenAgg.providerReportedTokens || 0,
      estimatedTokens: tokenAgg.estimatedTokens || 0,
      totalTokens: tokenAgg.totalTokens || 0,
      costAvailability: 'external_billing_required',
      providerReportedCostUsd: null,
      billingNote:
        'Token metrics distinguish provider_reported counts from character-estimated counts. Actual monetary costs require provider billing console export.',
    },
  };
}

module.exports = {
  FEATURE_DAILY_LIMITS,
  checkUsageLimits,
  recordUsage,
  getUserUsageSummary,
  getAdminUsageOverview,
};
