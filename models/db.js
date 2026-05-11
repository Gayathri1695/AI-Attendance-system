const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'attendance.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present','absent','late')),
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(student_id, date),
    FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sessions (
    date TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    ai_summary TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Seed default students if empty
const count = db.prepare('SELECT COUNT(*) as c FROM students').get();
if (count.c === 0) {
  const insert = db.prepare('INSERT INTO students (id, name, subject) VALUES (?, ?, ?)');
  const defaults = [
    ['S001', 'Aarav Sharma',    'Mathematics'],
    ['S002', 'Priya Patel',     'Mathematics'],
    ['S003', 'Rohan Mehta',     'Mathematics'],
    ['S004', 'Sneha Iyer',      'Mathematics'],
    ['S005', 'Vikram Nair',     'Mathematics'],
    ['S006', 'Deepa Krishnan',  'Mathematics'],
    ['S007', 'Arjun Reddy',     'Mathematics'],
    ['S008', 'Kavya Menon',     'Mathematics'],
    ['S009', 'Nikhil Joshi',    'Mathematics'],
  ];
  defaults.forEach(([id, name, subject]) => insert.run(id, name, subject));
  console.log('✓ Seeded default students');
}

module.exports = db;
