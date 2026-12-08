import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import sqlite3 from 'sqlite3';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

dotenv.config();
const app = express();
const JWT_SECRET = process.env.JWT_SECRET || 'megaconnect_secret_key_2083';

// 1. Security Headers & Payload Limit
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '15kb' }));

// 2. Rate Limiters
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. MEGACONNECT firewall blocked extra traffic.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'AI Rate Limit Reached: Please wait a minute before sending more AI requests.' },
});

app.use('/api/', apiLimiter);
app.use('/api/ai', aiLimiter);

// 3. Initialize Complete SQLite Database Schema
const db = new sqlite3.Database('./megaconnect.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campusId TEXT UNIQUE,
    name TEXT,
    email TEXT,
    role TEXT,
    department TEXT,
    password TEXT,
    attendance TEXT DEFAULT '84%',
    graduated INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subCode TEXT,
    student TEXT,
    semester TEXT,
    subject TEXT,
    topic TEXT,
    repoOrFile TEXT,
    status TEXT DEFAULT 'PENDING',
    createdAt TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticketId TEXT UNIQUE,
    category TEXT,
    department TEXT,
    priority TEXT,
    sla TEXT,
    formalSummary TEXT,
    autoAction TEXT,
    status TEXT DEFAULT 'OPEN'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tag TEXT,
    postedBy TEXT,
    date TEXT,
    title TEXT,
    body TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS attendance_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentId TEXT,
    role TEXT,
    sessionToken TEXT,
    timestamp TEXT,
    UNIQUE(studentId, sessionToken)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT,
    action TEXT,
    timestamp TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS alumni (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campusId TEXT,
    name TEXT,
    department TEXT,
    finalAttendance TEXT,
    archivedAt TEXT
  )`);

  // Seed default demo accounts & initial data if empty
  db.get('SELECT COUNT(*) AS count FROM users', (err, row) => {
    if (!err && row.count === 0) {
      const stmt = db.prepare(
        `INSERT INTO users (campusId, name, email, role, department, password, attendance, graduated, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      );
      stmt.run('MEGA-BCA-2080-042', 'Ujjawal Kumar Sah', 'ujjawal@megacollege.edu.np', 'STUDENT', 'BCA 7th Sem • Batch 2080', 'mega2083', '84%', 0);
      stmt.run('MEGA-BCA-019', 'Aarav Shrestha', 'aarav@megacollege.edu.np', 'STUDENT', 'BCA 7th Sem • Batch 2080', 'mega2083', '71% (Low)', 0);
      stmt.run('MEGA-BCA-2076-08', 'Rohan Thapa', 'rohan@megacollege.edu.np', 'STUDENT', 'BCA 8th Sem (Completed) • Batch 2076', 'mega2083', '89%', 1);
      stmt.run('MEGA-BCA-2076-14', 'Sita Karki', 'sita@megacollege.edu.np', 'STUDENT', 'BCA 8th Sem (Completed) • Batch 2076', 'mega2083', '91%', 1);
      stmt.run('MEGA-FAC-109', 'Prof. R. Sharma', 'r.sharma@megacollege.edu.np', 'TEACHER', 'Faculty • Dept. of BCA', 'mega2083', '96%', 0);
      stmt.run('MEGA-ADM-001', 'S. Adhikari', 'admin@megacollege.edu.np', 'ADMIN', 'Central Administration', 'mega2083', '100%', 0);
      stmt.finalize();
    }
  });

  db.get('SELECT COUNT(*) AS count FROM submissions', (err, row) => {
    if (!err && row.count === 0) {
      const stmt = db.prepare(
        `INSERT INTO submissions (subCode, student, semester, subject, topic, repoOrFile, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      stmt.run('SUB-01', 'Ujjawal Kumar Sah', 'BCA 7th Sem', 'Database Administration (CACS405)', 'Oracle 26ai Control File & Redo Log Lab', 'oracle_dba_lab.pdf', 'PENDING', new Date().toLocaleDateString());
      stmt.run('SUB-02', 'Neha Shah', 'BCA 7th Sem', 'Cloud Computing', 'AWS VPC & EC2 Security Group Setup', 'github.com/this-is-neha/cloud-lab', 'GRADED', new Date().toLocaleDateString());
      stmt.finalize();
    }
  });
});

// Helper to record Admin/System Audit Trail
const logAudit = (actor, action) => {
  const timestamp = new Date().toLocaleTimeString();
  db.run(`INSERT INTO audit_logs (actor, action, timestamp) VALUES (?, ?, ?)`, [actor, action, timestamp]);
};

// 4. Real JWT Authentication & Role Authorization Middleware
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer JWT token.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(403).json({ error: 'Forbidden: Invalid or expired JWT token.' });
  }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: `Access Denied: Requires ${allowedRoles.join(' or ')} role.` });
  }
  next();
};

// 5. Auth Routes: Sign Up with Campus ID + Passkey (Auto-Graduation Flagging), Sign In & Demo Quick Login
app.post('/api/auth/signup', (req, res) => {
  const { name, campusId, email, role, department, password } = req.body;
  if (!name || !campusId || !password) {
    return res.status(400).json({ error: 'Full Name, Mega College ID, and Portal Passkey are required.' });
  }

  const normalizedId = campusId.trim().toUpperCase();
  const normalizedEmail = (email || '').trim().toLowerCase() || null;
  const userRole = role || 'STUDENT';
  const isGraduated =
    userRole === 'STUDENT' && /Completed|Batch 2076|Batch 2077/i.test(department || '') ? 1 : 0;

  db.run(
    `INSERT INTO users (campusId, name, email, role, department, password, graduated) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [normalizedId, name.trim(), normalizedEmail, userRole, department || '', password, isGraduated],
    function (insertErr) {
      if (insertErr) return res.status(409).json({ error: 'Campus ID already registered.' });

      logAudit(
        name.trim(),
        `Registered new ${userRole} account (${normalizedId} • ${department || 'N/A'})${
          isGraduated ? ' [Flagged for Graduation Review]' : ''
        }`
      );

      const userPayload = {
        campusId: normalizedId,
        name: name.trim(),
        email: normalizedEmail,
        role: userRole,
        department: department || '',
      };
      const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '8h' });
      res.json({ token, user: userPayload });
    }
  );
});

app.post('/api/auth/login', (req, res) => {
  const { campusId, password, role, isDemoQuickLogin } = req.body;
  const normalizedId = (campusId || '').trim().toUpperCase();

  db.get(`SELECT * FROM users WHERE campusId = ?`, [normalizedId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'Campus ID not found.' });
    if (!user.active) return res.status(403).json({ error: 'Account suspended or archived by Admin.' });

    if (!isDemoQuickLogin && user.password !== password) {
      return res.status(401).json({ error: 'Invalid Portal Passkey.' });
    }

    const userPayload = {
      campusId: user.campusId,
      name: user.name,
      email: user.email,
      role: isDemoQuickLogin && role ? role : user.role,
      department: user.department,
    };
    const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '8h' });
    logAudit(user.name, `Authenticated into ${userPayload.role} portal`);
    res.json({ token, user: userPayload });
  });
});

// 6. Protected Submissions Routes (Student Upload -> Teacher Grade)
app.get('/api/submissions', verifyToken, (req, res) => {
  db.all(`SELECT * FROM submissions ORDER BY id DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/submissions', verifyToken, requireRole('STUDENT'), (req, res) => {
  const { semester, subject, topic, repoOrFile } = req.body;
  const subCode = `SUB-${Math.floor(100 + Math.random() * 900)}`;
  const createdAt = new Date().toLocaleDateString();

  db.run(
    `INSERT INTO submissions (subCode, student, semester, subject, topic, repoOrFile, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    [subCode, req.user.name, semester || 'BCA 7th Sem', subject, topic, repoOrFile, createdAt],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      logAudit(req.user.name, `Uploaded "${topic}" into ${subject}`);
      res.json({ id: this.lastID, subCode, student: req.user.name, semester, subject, topic, repoOrFile, status: 'PENDING' });
    }
  );
});

app.patch('/api/submissions/:subCode/grade', verifyToken, requireRole('TEACHER', 'ADMIN'), (req, res) => {
  db.run(`UPDATE submissions SET status = 'GRADED' WHERE subCode = ?`, [req.params.subCode], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    logAudit(req.user.name, `Approved & graded submission ${req.params.subCode}`);
    res.json({ updated: this.changes });
  });
});

// 7. Protected Notices Routes (Admin/Teacher Publish)
app.get('/api/notices', (req, res) => {
  db.all('SELECT * FROM notices ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/notices', verifyToken, requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const { tag, date, title, body } = req.body;
  db.run(
    `INSERT INTO notices (tag, postedBy, date, title, body) VALUES (?, ?, ?, ?, ?)`,
    [tag, `${req.user.name} (${req.user.role})`, date, title, body],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      logAudit(req.user.name, `Broadcasted circular: "${title}"`);
      res.json({ id: `N-${this.lastID}`, tag, postedBy: req.user.name, date, title, body });
    }
  );
});

// 8. Protected Admin User Directory, Audit Logs & Alumni Archive
app.get('/api/admin/overview', verifyToken, requireRole('ADMIN'), (req, res) => {
  db.all(`SELECT campusId, name, email, role, department, attendance, graduated, active FROM users`, [], (err, users) => {
    if (err) return res.status(500).json({ error: err.message });
    db.all(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 15`, [], (err2, logs) => {
      db.all(`SELECT * FROM alumni ORDER BY id DESC`, [], (err3, alumni) => {
        res.json({ users, auditLogs: logs || [], alumni: alumni || [] });
      });
    });
  });
});

app.patch('/api/admin/users/:campusId/toggle', verifyToken, requireRole('ADMIN'), (req, res) => {
  db.get(`SELECT * FROM users WHERE campusId = ?`, [req.params.campusId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });
    const newStatus = user.active ? 0 : 1;
    db.run(`UPDATE users SET active = ? WHERE campusId = ?`, [newStatus, req.params.campusId], () => {
      logAudit(req.user.name, `${newStatus ? 'Activated' : 'Suspended'} account ${user.name} (${user.campusId})`);
      res.json({ campusId: user.campusId, active: newStatus });
    });
  });
});

// Archive Graduated Students (Preserves academic records in alumni table)
app.post('/api/admin/users/:campusId/archive-alumni', verifyToken, requireRole('ADMIN'), (req, res) => {
  db.get(`SELECT * FROM users WHERE campusId = ?`, [req.params.campusId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'Student not found' });
    const archivedAt = new Date().toLocaleDateString();

    db.run(
      `INSERT INTO alumni (campusId, name, department, finalAttendance, archivedAt) VALUES (?, ?, ?, ?, ?)`,
      [user.campusId, user.name, user.department, user.attendance, archivedAt],
      () => {
        db.run(`DELETE FROM users WHERE campusId = ?`, [user.campusId], () => {
          logAudit(req.user.name, `Verified graduation & archived ${user.name} (${user.campusId}) to Alumni Registry`);
          res.json({ archived: true, campusId: user.campusId });
        });
      }
    );
  });
});

// 9. Tickets API (Protected Resolve for Admin)
app.get('/api/tickets', (req, res) => {
  db.all('SELECT * FROM tickets ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/tickets', verifyToken, (req, res) => {
  const { ticketId, category, department, priority, sla, formalSummary, autoAction } = req.body;
  db.run(
    `INSERT INTO tickets (ticketId, category, department, priority, sla, formalSummary, autoAction, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
    [ticketId, category || 'General', department, priority, sla, formalSummary, autoAction],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      logAudit(req.user.name, `Created ticket ${ticketId} -> ${department}`);
      res.json({ id: this.lastID, ...req.body, status: 'OPEN' });
    }
  );
});

app.patch('/api/tickets/:ticketId/resolve', verifyToken, requireRole('ADMIN'), (req, res) => {
  db.run(`UPDATE tickets SET status = 'RESOLVED' WHERE ticketId = ?`, [req.params.ticketId], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    logAudit(req.user.name, `Resolved campus ticket ${req.params.ticketId}`);
    res.json({ updated: this.changes });
  });
});

// 10. Time-Limited QR Attendance with Duplicate-Submission Protection
app.post('/api/attendance/scan', verifyToken, (req, res) => {
  const { qrToken } = req.body;
  const timestamp = new Date().toLocaleTimeString();

  db.run(
    `INSERT INTO attendance_logs (studentId, role, sessionToken, timestamp) VALUES (?, ?, ?, ?)`,
    [req.user.campusId, req.user.role, qrToken, timestamp],
    function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(409).json({ error: 'Duplicate submission blocked: Attendance already marked for this QR session.' });
        }
        return res.status(500).json({ error: err.message });
      }
      logAudit(req.user.name, `Marked QR attendance (${qrToken})`);
      res.json({ success: true, id: this.lastID, timestamp });
    }
  );
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'MEGACONNECT Secure Server Active',
    auth: 'Signed JWT + Role RBAC',
    database: 'SQLite Persistent',
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`MEGACONNECT Secure Backend running on http://localhost:${PORT}`);
});