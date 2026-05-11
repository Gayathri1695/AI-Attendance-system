const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');
const db = require('../models/db');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// POST analyze today's attendance
router.post('/analyze-today', async (req, res) => {
  const { date, label, present, absent, late, absentNames, lateNames, totalStudents } = req.body;
  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 400,
      messages: [{
        role: 'user',
        content: `You are a school attendance assistant. Analyze today's attendance and give a concise 3-4 sentence report.

Date: ${label || date}
Total students: ${totalStudents}
Present: ${present} | Absent: ${absent} | Late: ${late}
Absent students: ${absentNames || 'none'}
Late students: ${lateNames || 'none'}

Comment on the attendance rate, flag any concerns if attendance is low, and suggest one practical follow-up action for the teacher. Be direct and professional.`
      }]
    });
    const text = message.content[0].text;
    res.json({ analysis: text });
  } catch (err) {
    console.error('AI error:', err.message);
    res.status(500).json({ error: 'AI analysis failed: ' + err.message });
  }
});

// POST summarize attendance history
router.post('/summarize-history', async (req, res) => {
  try {
    const sessions = db.prepare(`
      SELECT date,
             COUNT(CASE WHEN status='present' THEN 1 END) as present,
             COUNT(CASE WHEN status='absent'  THEN 1 END) as absent,
             COUNT(CASE WHEN status='late'    THEN 1 END) as late,
             COUNT(*) as total
      FROM attendance
      GROUP BY date
      ORDER BY date DESC LIMIT 10
    `).all();

    if (!sessions.length) return res.json({ summary: 'No attendance history recorded yet.' });

    const lines = sessions.map(s =>
      `${s.date}: ${s.present}/${s.total} present, ${s.absent} absent, ${s.late} late`
    ).join('\n');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: `Analyze these attendance records for a class and provide a 4-5 sentence summary. Include trend observations, days with notably low/high attendance, and one actionable recommendation.

Records (most recent first):
${lines}

Be specific, practical, and concise.`
      }]
    });
    res.json({ summary: message.content[0].text });
  } catch (err) {
    console.error('AI error:', err.message);
    res.status(500).json({ error: 'AI summary failed: ' + err.message });
  }
});

// POST generate report insights
router.post('/report-insights', async (req, res) => {
  try {
    const report = db.prepare(`
      SELECT s.name,
             COUNT(a.id) as total,
             COUNT(CASE WHEN a.status='present' THEN 1 END) as present,
             ROUND(100.0 * COUNT(CASE WHEN a.status='present' THEN 1 END) / MAX(COUNT(a.id),1), 1) as rate
      FROM students s
      LEFT JOIN attendance a ON a.student_id = s.id
      GROUP BY s.id
      ORDER BY rate ASC
    `).all();

    if (!report.length) return res.json({ insights: 'No data to analyze yet.' });

    const lines = report.map(r => `${r.name}: ${r.rate}% (${r.present}/${r.total} days)`).join('\n');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: `As an attendance advisor, analyze these student attendance rates and provide:
1. Overall class health (1 sentence)
2. Students needing immediate follow-up (below 75%) — list them with rates
3. One specific intervention strategy

Student attendance rates:
${lines}

Keep response under 150 words. Be direct and actionable.`
      }]
    });
    res.json({ insights: message.content[0].text });
  } catch (err) {
    console.error('AI error:', err.message);
    res.status(500).json({ error: 'AI insights failed: ' + err.message });
  }
});

module.exports = router;
