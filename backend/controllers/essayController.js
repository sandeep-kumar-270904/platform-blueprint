exports.adaptEssay = async (req, res) => {
  try {
    const { originalEssayId, scholarshipRequirements } = req.body;
    const geminiService = require('../services/geminiService');
    
    // Call gemini to adapt the essay
    const adaptedContent = await geminiService.generateText(
      `Adapt this essay for ${scholarshipRequirements}`,
      'essay_adaptation',
      req.user?.id
    );
    
    res.json({ adaptedContent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message || 'Error adapting essay', unavailable: Boolean(err.unavailable) });
  }
};
