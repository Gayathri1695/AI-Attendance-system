const express = require('express');
const router = express.Router();
const db = require('../models/db');

// GET attendance for a specific date
router.get('/date/:date', (req, res) => {
  const records = db.prepare(`
    SELECT a.student_id, a.status, s.name, s.subject
    FROM attendance a
    JOIN students s ON a.student_id = s.id
    WHERE a.date = ?
  `).all(req.params.date);
  res.json(records);
});

// GET all sessions (dates with saved attendance)
router.get('/sessions', (req, res) => {
  const sessions = db.prepare(`
    SELECT s.date, s.label, s.ai_summary,
           COUNT(CASE WHEN a.status='present' THEN 1 END) as present,
           COUNT(CASE WHEN a.status='absent'  THEN 1 END) as absent,
           COUNT(CASE WHEN a.status='late'    THEN 1 END) as late
    FROM sessions s
    LEFT JOIN attendance a ON a.date = s.date
    GROUP BY s.date
    ORDER BY s.date DESC
  `).all();
  res.json(sessions);
});

// GET all attendance for a session with student details
router.get('/session/:date', (req, res) => {
  const session = db.prepare('SELECT * FROM sessions WHERE date = ?').get(req.params.date);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  const records = db.prepare(`
    SELECT a.student_id, a.status, s.name, s.subject
    FROM attendance a
    JOIN students s ON a.student_id = s.id
    WHERE a.date = ?
    ORDER BY s.name
  `).all(req.params.date);
  res.json({ session, records });
});

// POST save attendance for a date
router.post('/save', (req, res) => {
  const { date, label, records } = req.body;
  if (!date || !records) return res.status(400).json({ error: 'date and records required' });

  const saveSession = db.transaction(() => {
    db.prepare(`INSERT INTO sessions (date, label) VALUES (?, ?)
      ON CONFLICT(date) DO UPDATE SET label=excluded.label`).run(date, label || date);
    const upsert = db.prepare(`INSERT INTO attendance (student_id, date, status) VALUES (?, ?, ?)
      ON CONFLICT(student_id, date) DO UPDATE SET status=excluded.status`);
    for (const [student_id, status] of Object.entries(records)) {
      upsert.run(student_id, date, status);
    }
  });

  saveSession();
  res.json({ success: true });
});

// GET per-student attendance rate (for reports)
router.get('/report', (req, res) => {
  const report = db.prepare(`
    SELECT s.id, s.name, s.subject,
           COUNT(a.id) as total_days,
           COUNT(CASE WHEN a.status='present' THEN 1 END) as present_days,
           COUNT(CASE WHEN a.status='absent'  THEN 1 END) as absent_days,
           COUNT(CASE WHEN a.status='late'    THEN 1 END) as late_days,
           ROUND(100.0 * COUNT(CASE WHEN a.status='present' THEN 1 END) / MAX(COUNT(a.id),1), 1) as rate
    FROM students s
    LEFT JOIN attendance a ON a.student_id = s.id
    GROUP BY s.id
    ORDER BY rate ASC
  `).all();
  res.json(report);
});

// GET recent sessions for AI analysis (last 10)
router.get('/recent', (req, res) => {
  const sessions = db.prepare(`
    SELECT date, label,
           COUNT(CASE WHEN status='present' THEN 1 END) as present,
           COUNT(CASE WHEN status='absent'  THEN 1 END) as absent,
           COUNT(CASE WHEN status='late'    THEN 1 END) as late
    FROM attendance
    GROUP BY date
    ORDER BY date DESC LIMIT 10
  `).all();
  res.json(sessions);
});

// PATCH save AI summary to a session
router.patch('/session/:date/summary', (req, res) => {
  const { summary } = req.body;
  db.prepare('UPDATE sessions SET ai_summary = ? WHERE date = ?').run(summary, req.params.date);
  res.json({ success: true });
});

module.exports = router;
