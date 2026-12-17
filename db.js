const path = require('path');
const Database = require('better-sqlite3');

// Build the full path to student_tasks.db in the project root
const dbPath = path.join(__dirname, 'student_tasks.db');

// Connect to (or create) the SQLite database
const db = new Database(dbPath);
console.log('Connected to the SQLite database:', dbPath);

// Enable foreign key enforcement
db.pragma('foreign_keys = ON');

// Create the Users table if it does not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  );
`);

// Create the Tasks table if it does not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS Tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(id)
  );
`);

console.log('Database tables (Users and Tasks) are ready.');

// Export the database connection for use in other files
module.exports = db;
