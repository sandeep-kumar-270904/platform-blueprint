const { GoogleGenerativeAI } = require('@google/generative-ai');
const mongoose = require('mongoose');
const logger = require('../utils/logger');
const GeminiUsage = require('../models/GeminiUsage');

const DEFAULT_MODEL = 'gemini-2.5-flash';
const REQUEST_TIMEOUT_MS = 20000;

function createAiUnavailableError(message = 'AI service is unavailable because GEMINI_API_KEY is not configured on this server.') {
  const err = new Error(message);
  err.statusCode = 503;
  err.unavailable = true;
  err.code = 'GEMINI_NOT_CONFIGURED';
  return err;
}

function withTimeout(promise, ms = REQUEST_TIMEOUT_MS) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Gemini request timed out after ${ms}ms`);
      err.statusCode = 504;
      err.code = 'GEMINI_TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function stripMarkdownJson(text) {
  let cleaned = String(text || '').trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json/i, '').replace(/```$/, '').trim();
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```/, '').replace(/```$/, '').trim();
  }
  return cleaned;
}

// Helper for exponential backoff on transient rate limits / 5xx responses
const withRetry = async (fn, maxRetries = 2) => {
  let attempt = 0;
  while (attempt <= maxRetries) {
    try {
      return await withTimeout(fn(), REQUEST_TIMEOUT_MS);
    } catch (error) {
      if ((error.status === 429 || (error.status >= 500 && error.status < 600)) && attempt < maxRetries) {
        attempt += 1;
        const delay = Math.pow(2, attempt) * 500;
        logger.warn(`Gemini API transient error, retrying in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        throw error;
      }
    }
  }
};

class GeminiService {
  constructor() {
    this.syncConfig();
  }

  syncConfig() {
    const rawKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    const isPlaceholder = !rawKey || rawKey === 'mock_key' || rawKey === 'dummy_key' || rawKey.startsWith('mock_');
    if (rawKey !== this._cachedKey || isPlaceholder !== this.isMock) {
      this._cachedKey = rawKey;
      this.isMock = isPlaceholder;
      this.genAI = isPlaceholder ? null : new GoogleGenerativeAI(rawKey);
    }
    return !this.isMock;
  }

  ensureConfigured(feature = 'AI generation') {
    if (!this.syncConfig() || !this.genAI) {
      throw createAiUnavailableError(`AI ${feature} is unavailable because GEMINI_API_KEY is not configured on this server.`);
    }
  }

  getModel(modelName = DEFAULT_MODEL) {
    this.ensureConfigured();
    return this.genAI.getGenerativeModel({ model: modelName });
  }

  async trackUsage(userId, feature) {
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) return;
    const date = new Date().toISOString().split('T')[0];

    const usage = await GeminiUsage.findOne({ userId, date, feature });
    if (usage && usage.calls >= 50) {
      const err = new Error(`Rate limit exceeded for feature: ${feature}. Try again tomorrow.`);
      err.statusCode = 429;
      throw err;
    }

    await GeminiUsage.findOneAndUpdate(
      { userId, date, feature },
      { $inc: { calls: 1 } },
      { upsert: true }
    );
  }

  async generateText(prompt, feature = 'general', userId = null) {
    this.ensureConfigured(feature);
    if (!prompt || typeof prompt !== 'string') {
      const err = new Error('Prompt is required');
      err.statusCode = 400;
      throw err;
    }

    if (userId) await this.trackUsage(userId, feature);

    try {
      const model = this.getModel();
      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error(`Gemini API Error (${feature}):`, error);
      const err = new Error('AI service temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async callGeminiAPI(prompt, feature = 'general', userId = null) {
    return this.generateText(prompt, feature, userId);
  }

  async scoreResume(resumeData, userId, jobDescription = null) {
    this.ensureConfigured('resume scoring');

    try {
      if (userId) await this.trackUsage(userId, 'ats_score');

      const model = this.getModel();
      const prompt = `
        You are an expert ATS (Applicant Tracking System) and recruiter. 
        Evaluate the following structured resume data and provide:
        1. An overall score from 0 to 100.
        2. A breakdown of categories (keyword_relevance, formatting, quantified_impact, completeness, action_verb_strength) with a short string value (e.g. "Excellent", "Good", "Needs Improvement").
        3. A list of specific, actionable tips to improve this resume (each tip having an 'issue', 'severity' (high/medium/low), and 'tip').
        ${jobDescription ? `4. A jobDescriptionMatch object containing 'percentage' and 'missingKeywords' (array of strings) extracted by comparing the resume to this JD:\n"""${jobDescription}"""\nPlease heavily weight keyword relevance and matching against this job description.` : ''}
        
        Resume Data:
        ${JSON.stringify(resumeData)}
        
        Return ONLY valid JSON matching this schema, without markdown formatting or code blocks:
        {
          "score": 85,
          "breakdown": {
            "keyword_relevance": "Good",
            "formatting": "Excellent",
            "quantified_impact": "Needs Improvement",
            "completeness": "Good",
            "action_verb_strength": "Good"
          },
          "tips": [
            {
              "issue": "Missing quantified achievements",
              "severity": "high",
              "tip": "Add specific metrics to your experience bullet points (e.g., 'improved by 20%')."
            }
          ]${jobDescription ? `,
          "jobDescriptionMatch": {
            "percentage": 75,
            "missingKeywords": ["Docker", "Kubernetes"]
          }` : ''}
        }
      `;

      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini API Error:', error);
      const err = new Error('Scoring temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateCoverLetter(resumeData, jobDescription, tone, userId) {
    this.ensureConfigured('cover letter generation');

    try {
      if (userId) await this.trackUsage(userId, 'cover_letter');

      const model = this.getModel();
      const prompt = `
        You are an expert career coach writing a cover letter.
        Tone: ${tone || 'formal'}
        
        Resume Data:
        ${JSON.stringify(resumeData)}
        
        Job Description:
        ${jobDescription ? jobDescription : 'Not provided. Write a general cover letter.'}
        
        Write a cohesive, professional cover letter draft that specifically references the candidate's actual projects and experience from the provided resume data. 
        Ensure it aligns with the job description if provided. Do NOT include placeholder brackets for things like [Date] or [Company Name] if they are absent; adapt the text intelligently. 
        Output ONLY the cover letter text.
      `;

      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini API Error generating cover letter:', error);
      const err = new Error('Generation temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async parseResumeData(rawText, userId) {
    this.ensureConfigured('resume parsing');

    try {
      if (userId) await this.trackUsage(userId, 'resume_parse');

      const model = this.getModel();
      const prompt = `
        You are an expert resume parser. Extract the structured data from the following raw resume text (which might be from OCR of an image or a messy format) and map it to this JSON schema:
        {
          "personalInfo": { "fullName": "", "email": "", "phone": "", "location": "" },
          "professionalSummary": "",
          "experience": [{ "company": "", "position": "", "location": "", "startDate": "", "endDate": "", "description": "", "current": false }],
          "education": [{ "institution": "", "degree": "", "fieldOfStudy": "", "startDate": "", "endDate": "", "current": false }],
          "skills": [""],
          "projects": [{ "name": "", "description": "", "technologies": [""], "link": "" }]
        }
        
        Raw Text:
        ${rawText}
        
        Respond STRICTLY with a valid JSON object matching this schema. Do not include markdown formatting or code blocks. Best effort parsing.
      `;

      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini API Error parsing resume:', error);
      const err = new Error('Parsing temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateCareerNextSteps(userSkills, gapSkills, userId) {
    this.ensureConfigured('career next steps');
    const resolvedUserSkills = Array.isArray(userSkills) ? userSkills : [];
    const resolvedGaps = Array.isArray(gapSkills) ? gapSkills : [];

    if (userId) await this.trackUsage(userId, 'career_insights');
    const model = this.getModel();
    const prompt = `You are an expert career coach. The user has these skills on their resume: ${resolvedUserSkills.join(', ')}. 
    Based on the jobs they applied to, they are missing these key skills: ${resolvedGaps.join(', ')}.
    Provide 3 concrete, actionable next steps (1 sentence each) they should take to improve their resume and career readiness.
    Format as a raw JSON array of strings.`;

    try {
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini insights error:', error);
      const err = new Error('Career insights temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateTailoringSuggestions(resume, jobDescription, userId) {
    this.ensureConfigured('resume tailoring');
    if (userId) await this.trackUsage(userId, 'resume_tailoring');

    const model = this.getModel();
    const prompt = `You are an expert resume writer. The user is applying for a job with this description:
    ${jobDescription}
    
    Here is their current resume data:
    ${JSON.stringify(resume)}
    
    Suggest specific rewording of bullet points to better align with the job description. Do not fabricate experience they don't have.
    Return the result as a raw JSON array of objects with the following keys:
    "section" (e.g. "experience", "projects"), "originalText" (the exact text to replace), "suggestedText" (the new text).
    Return ONLY the raw JSON array.`;

    try {
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini tailoring error:', error);
      const err = new Error('Tailoring suggestions temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async adaptEssay(originalEssay, newPrompt, userId) {
    this.ensureConfigured('essay adaptation');
    try {
      if (userId) await this.trackUsage(userId, 'essay_adaptation');
      const model = this.getModel();
      const prompt = `You are an expert scholarship essay consultant.
      The applicant has previously written this essay:
      "${originalEssay}"
      
      They are now applying for a scholarship with this specific prompt:
      "${newPrompt}"
      
      Suggest how they should adapt their original essay to perfectly answer the new prompt. 
      Provide a revised draft that repurposes their original content but explicitly addresses the new prompt's constraints and themes.
      Return ONLY the revised text. Do not include any meta-commentary or JSON formatting.`;

      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini API Error adapting essay:', error);
      const err = new Error('AI Adaptation temporarily unavailable, please try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateNarrative(resumeData, userId) {
    this.ensureConfigured('career narrative');
    try {
      if (userId) await this.trackUsage(userId, 'narrative');
      const model = this.getModel();
      const prompt = `
      You are an expert career coach and storyteller.
      Take the following structured resume data and weave it into a flowing, professional 3-4 paragraph narrative.
      It should read like an engaging "About Me" or professional biography that could be used on a portfolio page.
      Highlight the progression, key achievements, and core skills without just listing them.
      Do not use bullet points. Make it engaging, professional, and authentic to the person's real experience.
  
      Resume Data:
      ${JSON.stringify(resumeData, null, 2)}
      `;

      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Narrative Error:', error);
      const err = new Error('Failed to generate narrative');
      err.statusCode = 502;
      throw err;
    }
  }

  async panicRebuild(resumeContext, targetRole, focus, topSkills, userId) {
    this.ensureConfigured('panic rebuild');
    try {
      if (userId) await this.trackUsage(userId, 'panic_rebuild');
      const prompt = `You are an expert resume editor working under extreme time pressure for a user.
      The user is applying for: "${targetRole}"
      They want to emphasize this recent experience: "${focus}"
      Their top skills for this job: "${topSkills}"
      
      Here is their EXISTING resume data:
      ${JSON.stringify(resumeContext)}
      
      YOUR ONLY TASK: Reorder and prioritize the EXISTING bullets, experience entries, and skills so that the most relevant information for "${targetRole}" appears first.
      DO NOT FABRICATE OR INVENT NEW EXPERIENCE, SKILLS, OR BULLET POINTS. Only reorder and re-weigh what is provided.
      
      Return the restructured resume data in the exact same JSON format (summary, experience array, education array, skills array, projects array).`;

      const model = this.getModel();
      const result = await withRetry(() => model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      }));

      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Panic Rebuild Error:', error);
      const err = new Error('Failed to rapidly rebuild resume via Gemini');
      err.statusCode = 502;
      throw err;
    }
  }

  async chatWithCoach(sessionHistory, userMessage, dynamicContext, userId) {
    this.ensureConfigured('coach chat');
    try {
      if (userId) await this.trackUsage(userId, 'coach_chat');
      const model = this.getModel();

      const isScholarship = dynamicContext.type === 'scholarships';
      const promptText = `You are an AI ${isScholarship ? 'Scholarship & Career Coach' : 'Resume Coach'} assisting the user with their career goals.
YOUR ROLE: You provide objective, task-focused advice based on their actual ${isScholarship ? 'scholarship applications and essays' : 'resume data'} and past conversation.
DO NOT act as a human relationship or emotional support figure. Stay strictly task-focused and professional.

User Context:
${JSON.stringify(dynamicContext)}

Conversation History:
${JSON.stringify(sessionHistory.map((m) => m.role + ': ' + m.message))}

User Message:
${userMessage}

Based on the context, provide a helpful and constructive response. Also extract up to 3 "focusAreas" (topics the user should work on, like "quantifying impact" or "interview confidence").
Respond STRICTLY with a valid JSON object matching this schema, without markdown blocks:
{
  "message": "Your response to the user",
  "newFocusAreas": ["area1", "area2"]
}`;

      const result = await withRetry(() => model.generateContent(promptText));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini API Error in Coach Chat:', error);
      const err = new Error('Coach temporarily unavailable, try again');
      err.statusCode = 502;
      throw err;
    }
  }

  async simulateCareerPath(resumeContext, targetRole, userId = null) {
    this.ensureConfigured('career simulation');
    if (userId) await this.trackUsage(userId, 'career_simulation');

    try {
      const model = this.getModel();
      const prompt = `
        You are an experienced technical career strategist. Based strictly on this resume context:
        ${resumeContext}

        Map a realistic 12-to-24-month transition plan toward the target role "${targetRole}".
        Return ONLY valid JSON:
        {
          "readinessScore": 70,
          "matchingStrengths": ["string"],
          "skillGaps": ["string"],
          "milestones": [{ "phase": "Months 1-3", "focus": "string", "deliverable": "string" }]
        }
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Career Simulator Error:', error);
      const err = new Error('Career simulation temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateInterviewQuestions(resumeContext, jobDescription, userId = null) {
    this.ensureConfigured('interview question generation');
    if (userId) await this.trackUsage(userId, 'interview_questions');

    try {
      const model = this.getModel();
      const prompt = `
        Generate 5 targeted interview questions grounded in this candidate resume and optional job description.
        Resume: ${resumeContext}
        Job Description: ${jobDescription || 'General software engineering / technical role'}
        Return ONLY a JSON array of objects with keys "question" and "category" ("technical", "behavioral", or "system_design").
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Interview Questions Error:', error);
      const err = new Error('Interview question generation temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async evaluateInterviewAnswer(question, answer, category = 'technical', userId = null) {
    this.ensureConfigured('interview answer evaluation');
    if (userId) await this.trackUsage(userId, 'interview_evaluation');

    try {
      const model = this.getModel();
      const prompt = `
        Evaluate this ${category} interview answer strictly and constructively.
        Question: ${question}
        Candidate Answer: ${answer}
        Return ONLY valid JSON:
        {
          "strengths": ["string"],
          "improvementAreas": ["string"],
          "score": 80
        }
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Interview Evaluation Error:', error);
      const err = new Error('Interview answer evaluation temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateNegotiationPoints(resumeContext, role, offerAmount, marketData, userId = null) {
    this.ensureConfigured('salary negotiation points');
    if (userId) await this.trackUsage(userId, 'salary_negotiation');

    try {
      const model = this.getModel();
      const prompt = `
        Generate grounded offer negotiation talking points for role "${role}" (offer: ${offerAmount || 'unspecified'}).
        Market Data: ${JSON.stringify(marketData || {})}
        Resume Context: ${resumeContext}
        Return ONLY valid JSON:
        {
          "recommendedCounterRange": "string",
          "talkingPoints": ["string"],
          "riskNotes": ["string"]
        }
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Negotiation Error:', error);
      const err = new Error('Negotiation coaching temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async exportLinkedInSummary(resumeContext, userId = null) {
    this.ensureConfigured('LinkedIn summary export');
    if (userId) await this.trackUsage(userId, 'linkedin_export');

    try {
      const model = this.getModel();
      const prompt = `
        Convert this resume into a crisp LinkedIn headline, About summary, and highlighted experience bullets without inventing facts.
        Resume: ${resumeContext}
        Return ONLY valid JSON:
        {
          "headline": "string",
          "about": "string",
          "featuredSkills": ["string"]
        }
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini LinkedIn Export Error:', error);
      const err = new Error('LinkedIn export temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async translateResume(resumeData, targetLanguage, userId = null) {
    this.ensureConfigured('resume translation');
    if (userId) await this.trackUsage(userId, 'resume_translation');

    try {
      const model = this.getModel();
      const prompt = `
        Translate all natural-language text fields in this JSON resume into ${targetLanguage}.
        Preserve structure, keys, arrays, dates, emails, and proper nouns. Do not invent experience.
        Resume JSON:
        ${JSON.stringify(resumeData)}
        Return ONLY valid JSON matching the input structure.
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Translate Resume Error:', error);
      const err = new Error('Resume translation temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async proposeResumeEdit(resumeContext, instruction, userId = null) {
    this.ensureConfigured('resume edit proposal');
    if (userId) await this.trackUsage(userId, 'resume_edit_proposal');

    try {
      const model = this.getModel();
      const prompt = `
        Suggest targeted, truthful edits to the resume sections based strictly on this instruction:
        "${instruction}"
        Existing Resume Context:
        ${JSON.stringify(resumeContext)}
        Return ONLY valid JSON with a summary and proposed section changes:
        {
          "summary": "string",
          "changes": [{ "section": "string", "original": "string", "proposed": "string", "reason": "string" }]
        }
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return JSON.parse(stripMarkdownJson(result.response.text()));
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Propose Edit Error:', error);
      const err = new Error('Resume edit proposal temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateScholarshipExplanation(userProfile, scholarshipDetails, userId) {
    this.ensureConfigured('scholarship match explanation');

    try {
      if (userId) await this.trackUsage(userId, 'scholarship_explanation');
      const model = this.getModel();
      const prompt = `
        You are an expert scholarship advisor. Explain briefly (max 3 sentences) why the user is a good match for this scholarship. 
        Focus strictly on factual overlap between the user's profile and the scholarship's eligibility criteria.
        
        User Profile:
        ${JSON.stringify(userProfile, null, 2)}
        
        Scholarship Details:
        ${JSON.stringify(scholarshipDetails, null, 2)}
      `;

      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini scholarship explanation generation failed:', error);
      const err = new Error('Failed to generate match explanation');
      err.statusCode = 502;
      throw err;
    }
  }

  async generateNewsSummary(title, url, description) {
    this.ensureConfigured('news summary');
    try {
      const model = this.getModel();
      const prompt = `
        You are an expert tech news editor. Provide a concise, engaging 2-3 sentence summary of the following news article.
        
        Title: ${title}
        URL: ${url}
        Description/Excerpt: ${description || 'N/A'}
        
        Focus on the core factual takeaways. Do not include introductory phrases like "This article discusses". Just the summary.
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini News Summary Error:', error);
      const err = new Error('Summary temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }

  async draftRecommendation(relationship, resumeSnapshot = null, requestNotes = '') {
    this.ensureConfigured('recommendation drafting');
    const applicantName = resumeSnapshot?.fullName || 'the candidate';

    try {
      const model = this.getModel();
      const prompt = `
        You are helping a ${relationship || 'mentor/professor'} draft a professional recommendation letter for ${applicantName}.
        Write a concise, credible, well-structured letter (250-350 words) grounded strictly in the provided background summary and notes. Do not invent metrics or credentials.

        Background Summary:
        ${JSON.stringify(resumeSnapshot || {})}

        Recommender Notes:
        ${requestNotes || 'None provided'}
      `;
      const result = await withRetry(() => model.generateContent(prompt));
      return result.response.text().trim();
    } catch (error) {
      if (error.statusCode) throw error;
      logger.error('Gemini Draft Recommendation Error:', error);
      const err = new Error('Recommendation draft temporarily unavailable');
      err.statusCode = 502;
      throw err;
    }
  }
}

module.exports = new GeminiService();
