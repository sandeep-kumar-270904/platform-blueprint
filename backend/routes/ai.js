const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'dummy_key');
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

// POST /api/ai/review-helper
router.post('/review-helper', authMiddleware, async (req, res) => {
  try {
    const { bulletPoints, pros, cons } = req.body;
    if (!bulletPoints && (!pros || !cons)) {
      return res.status(400).json({ message: 'Please provide some bullet points or pros/cons to expand.' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        message: 'AI review generation is unavailable because GEMINI_API_KEY is not configured on this server.',
        unavailable: true
      });
    }

    const prompt = `
      You are an AI assistant helping a student write a review for their college. 
      Please convert the following raw thoughts, pros, and cons into a well-structured, professional, and helpful review paragraph (max 150 words). Do not add any new information that wasn't implied by the user's input.
      
      Bullet Points/Thoughts: ${bulletPoints || 'None'}
      Pros: ${pros || 'None'}
      Cons: ${cons || 'None'}
      
      Review:
    `;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const reviewText = response.text().trim();

    res.json({ reviewText });
  } catch (error) {
    console.error("Gemini AI Error:", error);
    res.status(500).json({ message: 'Error generating review text', error: error.message });
  }
});

// POST /api/ai/connection-assistant
router.post('/connection-assistant', authMiddleware, async (req, res) => {
  try {
    const { intent, alumniName, userProfile } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        message: 'AI connection drafting is unavailable because GEMINI_API_KEY is not configured on this server.',
        unavailable: true
      });
    }

    const prompt = `
      You are an AI assistant helping a student write a professional connection request message on an alumni networking platform.
      The student wants to connect with ${alumniName}. 
      The stated intent for the connection is: ${intent}.
      Keep the message under 300 characters. Be polite, professional, and concise. Do not include placeholders like [Your Name].
      Message:
    `;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    res.json({ message: response.text().trim() });
  } catch (error) {
    console.error("Gemini AI Error:", error);
    res.status(500).json({ message: 'Error generating message', error: error.message });
  }
});

// POST /api/ai/session-prep
router.post('/session-prep', authMiddleware, async (req, res) => {
  try {
    const { alumniName, alumniRole, alumniCompany, alumniHistory } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        message: 'AI session prep is unavailable because GEMINI_API_KEY is not configured on this server.',
        unavailable: true
      });
    }

    const prompt = `
      You are an AI assistant helping a student prepare for a 1:1 mentorship session.
      The student is meeting with ${alumniName}, who is currently a ${alumniRole} at ${alumniCompany}.
      Their career history is: ${JSON.stringify(alumniHistory || [])}.
      
      Please generate a bulleted list of 3-5 highly specific, insightful questions the student should ask this alumni based on their career path and current role.
      Questions:
    `;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    res.json({ notes: response.text().trim() });
  } catch (error) {
    console.error("Gemini AI Error:", error);
    res.status(500).json({ message: 'Error generating prep notes', error: error.message });
  }
});

// POST /api/ai/generate-content (used by NoteAIFeatures component for note summary/quiz)
router.post('/generate-content', authMiddleware, async (req, res) => {
  try {
    const { noteId, type } = req.body || {};
    if (!noteId || !['summary', 'quiz'].includes(type)) {
      return res.status(400).json({ message: 'noteId and valid type (summary or quiz) are required.' });
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    if (!apiKey || apiKey === 'dummy_key' || apiKey.startsWith('mock_')) {
      return res.status(503).json({
        message: 'AI study generation is unavailable because GEMINI_API_KEY is not configured on this server.',
        unavailable: true
      });
    }

    const Note = require('../models/Note');
    const note = await Note.findById(noteId).lean();
    if (!note) {
      return res.status(404).json({ message: 'Note not found.' });
    }

    const activeGenAI = new GoogleGenerativeAI(apiKey);
    const activeModel = activeGenAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    const noteContext = [note.title, note.subject, note.description, note.markdown_content, note.content].filter(Boolean).join('\n').slice(0, 6000);

    if (type === 'summary') {
      const result = await activeModel.generateContent(
        `Summarize these student study notes concisely into clear key takeaways:\n\n${noteContext}`
      );
      return res.json({ content: result.response.text().trim() });
    }

    const result = await activeModel.generateContent(
      `Create 3 multiple-choice study questions based on these notes. Return ONLY a JSON array of objects with keys "question", "options" (4 strings), and "correctAnswer" (0-based index).\n\n${noteContext}`
    );
    let raw = result.response.text().trim();
    if (raw.startsWith('```json')) raw = raw.replace(/^```json/i, '').replace(/```$/, '').trim();
    else if (raw.startsWith('```')) raw = raw.replace(/^```/, '').replace(/```$/, '').trim();
    return res.json({ content: JSON.parse(raw) });
  } catch (error) {
    console.error('Gemini Note AI Error:', error);
    return res.status(500).json({ message: 'Error generating note study content' });
  }
});

module.exports = router;
