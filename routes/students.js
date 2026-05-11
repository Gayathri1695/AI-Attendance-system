const express = require('express');
const router = express.Router();
const db = require('../models/db');

// GET all students
router.get('/', (req, res) => {
  const students = db.prepare('SELECT * FROM students ORDER BY name').all();
  res.json(students);
});

// POST add student
router.post('/', (req, res) => {
  const { id, name, subject } = req.body;
  if (!id || !name) return res.status(400).json({ error: 'id and name are required' });
  if (db.prepare('SELECT id FROM students WHERE id = ?').get(id)) {
    return res.status(409).json({ error: 'Student ID already exists' });
  }
  db.prepare('INSERT INTO students (id, name, subject) VALUES (?, ?, ?)').run(id, name, subject || 'General');
  res.json({ success: true, student: { id, name, subject: subject || 'General' } });
});

// DELETE student
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
