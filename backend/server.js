/* =====================================================================
   Examify backend — zero-dependency Node server
   • Serves ../frontend (clean URLs: /login, /student-dashboard ...)
   • Real accounts: scrypt-hashed passwords, bearer-token sessions
   • Role-based API: teachers manage assessments, students attempt them
   • Server-side grading (students never receive correct answers early)
   • Data persisted in backend/data.json
   Run:  node server.js   (default http://localhost:5500)
   Teacher sign-up needs the invite code (env TEACHER_CODE, default EXAMIFY2026)
   ===================================================================== */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 5500;
const TEACHER_CODE = process.env.TEACHER_CODE || 'EXAMIFY2026';
const FRONTEND = path.resolve(__dirname, '..', 'frontend');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const SESSION_MS = 1000 * 60 * 60 * 24 * 7;       // 7 days
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon'
};

/* ---------------- helpers ---------------- */
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const uid = p => p + '_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const hashPassword = pw => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex'); };
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(String(pw), salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const publicUser = u => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, roll: u.roll || '' });
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/* ---------------- tiny JSON database ---------------- */
let db = { users: [], exams: [], results: [], attempts: [], sessions: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch { /* first run */ }
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(db, null, 2), err => { if (!err) fs.rename(tmp, DATA_FILE, () => { }); });
  }, 80);
}
process.on('SIGINT', () => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); } catch { } process.exit(0); });
process.on('SIGTERM', () => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); } catch { } process.exit(0); });

function seed() {
  if (db.users.length) return;
  const teacher = { id: 'u_teacher_demo', name: 'Demo Teacher', email: 'teacher@demo.com', role: 'teacher', roll: '', passwordHash: hashPassword('teacher123') };
  const student = { id: 'u_student_demo', name: 'Demo Student', email: 'student@demo.com', role: 'student', roll: 'CS2024001', passwordHash: hashPassword('student123') };
  db.users.push(teacher, student);
  const q = (text, options, correct, explanation, marks = 2) => ({ id: uid('q'), text, options, correct, marks, explanation });
  const now = Date.now();
  db.exams.push(
    {
      id: 'e_js_basics', title: 'JavaScript Fundamentals Quiz', category: 'Web Development', duration: 10, passing: 60,
      description: 'Basic concepts of JavaScript: variables, types, functions and arrays.', negativeMarking: 0, shuffleQuestions: false, isDraft: false,
      createdBy: teacher.id, createdAt: now - 86400000 * 2,
      questions: [
        q('Which keyword declares a block-scoped variable that can be reassigned?', ['var', 'let', 'const', 'static'], 1, '`let` is block scoped and reassignable; `const` cannot be reassigned.'),
        q('What does `typeof null` return?', ['"null"', '"undefined"', '"object"', '"number"'], 2, 'This is a historical quirk of JavaScript — typeof null is "object".'),
        q('Which array method returns a NEW array with the results of calling a function on every element?', ['forEach', 'map', 'push', 'splice'], 1, '`map` returns a new array; `forEach` returns undefined.'),
        q('What is the output of `console.log(2 + "2")`?', ['4', '"22"', 'NaN', 'Error'], 1, 'The + operator concatenates when one operand is a string.'),
        q('Which method converts a JSON string into a JavaScript object?', ['JSON.stringify()', 'JSON.parse()', 'JSON.object()', 'JSON.convert()'], 1, 'JSON.parse() parses a JSON string; stringify() does the opposite.')
      ]
    },
    {
      id: 'e_ds_basics', title: 'Data Structures Basics', category: 'Computer Science', duration: 15, passing: 50,
      description: 'Stacks, queues, linked lists, trees and complexity basics.', negativeMarking: 0, shuffleQuestions: false, isDraft: false,
      createdBy: teacher.id, createdAt: now - 86400000,
      questions: [
        q('Which data structure follows the LIFO principle?', ['Queue', 'Stack', 'Array', 'Graph'], 1, 'A stack is Last-In-First-Out.'),
        q('Which data structure follows the FIFO principle?', ['Stack', 'Tree', 'Queue', 'Heap'], 2, 'A queue is First-In-First-Out.'),
        q('Time complexity of binary search on a sorted array?', ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], 1, 'Each step halves the search space, so O(log n).'),
        q('Which traversal of a BST gives sorted order?', ['Preorder', 'Postorder', 'Inorder', 'Level order'], 2, 'Inorder traversal of a BST visits nodes in ascending order.'),
        q('Which structure is best for implementing recursion call tracking?', ['Queue', 'Stack', 'Hash table', 'Graph'], 1, 'The call stack stores function calls in LIFO order.')
      ]
    }
  );
  persist();
}
seed();

/* ---------------- sessions & auth ---------------- */
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { userId, exp: Date.now() + SESSION_MS };
  const now = Date.now();
  Object.keys(db.sessions).forEach(t => { if (db.sessions[t].exp < now) delete db.sessions[t]; });
  persist();
  return token;
}
function authUser(req) {
  const m = /^Bearer\s+([a-f0-9]{64})$/i.exec(req.headers.authorization || '');
  if (!m) return null;
  const s = db.sessions[m[1].toLowerCase()];
  if (!s || s.exp < Date.now()) return null;
  return db.users.find(u => u.id === s.userId) || null;
}
const requireUser = req => { const u = authUser(req); if (!u) throw new HttpError(401, 'Please login again.'); return u; };
const requireRole = (req, role) => { const u = requireUser(req); if (u.role !== role) throw new HttpError(403, `Only ${role}s can do this.`); return u; };

// basic brute-force protection: 8 failed logins / 10 min per ip+email
const fails = new Map();
function checkRate(key) { const f = fails.get(key); if (f && f.count >= 8 && Date.now() - f.first < 600000) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.'); }
function noteFail(key) { const f = fails.get(key); if (!f || Date.now() - f.first > 600000) fails.set(key, { count: 1, first: Date.now() }); else f.count++; }

/* ---------------- exam helpers ---------------- */
function cleanExam(data, existing) {
  if (!data || typeof data !== 'object') throw new HttpError(400, 'Invalid data.');
  const title = String(data.title || '').trim();
  if (!title) throw new HttpError(400, 'Title is required.');
  if (title.length > 150) throw new HttpError(400, 'Title is too long (max 150 characters).');
  if (!Array.isArray(data.questions) || !data.questions.length) throw new HttpError(400, 'Add at least one question.');
  if (data.questions.length > 100) throw new HttpError(400, 'Maximum 100 questions per assessment.');
  const oldIds = new Set(existing ? existing.questions.map(q => q.id) : []);
  const questions = data.questions.map((q, i) => {
    const text = String((q && q.text) || '').trim();
    if (!text) throw new HttpError(400, `Question ${i + 1}: text is empty.`);
    const options = Array.isArray(q.options) ? q.options.map(o => String(o).trim()).filter(Boolean) : [];
    if (options.length < 2) throw new HttpError(400, `Question ${i + 1}: at least 2 options required.`);
    if (options.length > 6) throw new HttpError(400, `Question ${i + 1}: maximum 6 options.`);
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= options.length) throw new HttpError(400, `Question ${i + 1}: select the correct option.`);
    return {
      id: typeof q.id === 'string' && oldIds.has(q.id) ? q.id : uid('q'),
      text, options, correct: q.correct,
      marks: clamp(Math.round(Number(q.marks)) || 1, 1, 100),
      explanation: String(q.explanation || '').trim().slice(0, 500)
    };
  });
  return {
    title, category: (String(data.category || '').trim() || 'General').slice(0, 60),
    duration: clamp(Math.round(Number(data.duration)) || 15, 1, 300),
    passing: clamp(Number(data.passing) || 60, 1, 100),
    description: String(data.description || '').trim().slice(0, 500),
    negativeMarking: clamp(Number(data.negativeMarking) || 0, 0, 10),
    shuffleQuestions: !!data.shuffleQuestions, isDraft: !!data.isDraft, questions
  };
}
// Students never see the right answers / explanations until they have submitted
const forStudent = e => ({ ...e, questions: e.questions.map(({ correct, explanation, ...q }) => q) });
const totalMarks = e => e.questions.reduce((s, q) => s + (Number(q.marks) || 0), 0);

function grade(exam, user, body, attempt) {
  const answers = body && typeof body.answers === 'object' && body.answers ? body.answers : {};
  const negVal = Math.max(0, Number(exam.negativeMarking) || 0);
  let raw = 0, neg = 0;
  const clean = {};
  exam.questions.forEach(q => {
    const a = answers[q.id];
    if (Number.isInteger(a) && a >= 0 && a < q.options.length) {
      clean[q.id] = a;
      if (a === q.correct) raw += Number(q.marks) || 0; else if (negVal > 0) neg += negVal;
    }
  });
  const score = Math.max(0, Math.round((raw - neg) * 100) / 100);
  const total = totalMarks(exam);
  const percentage = total ? clamp(Math.round((score / total) * 100), 0, 100) : 0;
  const disqualified = !!body.disqualified;
  const limit = exam.duration * 60;
  const elapsed = attempt ? Math.floor((Date.now() - attempt.start) / 1000) : Number(body.timeTaken) || 0;
  return {
    id: uid('r'), examId: exam.id, examTitle: exam.title, category: exam.category, teacherId: exam.createdBy,
    studentId: user.id, studentName: user.name, studentRoll: user.roll || '',
    answers: clean, score, rawScore: raw, negativeDeductions: neg, total, percentage,
    negativeMarking: negVal, passingPercentage: exam.passing,
    passed: !disqualified && percentage >= exam.passing, disqualified,
    strikes: clamp(Math.round(Number(body.strikes)) || 0, 0, 99),
    timeTaken: clamp(elapsed, 0, limit), submittedAt: Date.now(),
    questions: exam.questions
  };
}
const summary = ({ questions, answers, ...r }) => r;

/* ---------------- API ---------------- */
async function handleApi(req, res, pathname) {
  const method = req.method;
  const body = (method === 'POST' || method === 'PUT') ? await readBody(req) : {};
  let m;

  if (pathname === '/api/health' && method === 'GET') return { status: 'ok', app: 'Examify', time: new Date().toISOString() };

  /* ---- auth ---- */
  if (pathname === '/api/register' && method === 'POST') {
    const name = String(body.name || '').trim(), email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || ''), role = body.role, roll = String(body.roll || '').trim();
    if (!name || !email || !password) throw new HttpError(400, 'Please fill all required fields.');
    if (name.length > 80) throw new HttpError(400, 'Name is too long.');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters.');
    if (!['student', 'teacher'].includes(role)) throw new HttpError(400, 'Select a valid role.');
    if (role === 'student' && !roll) throw new HttpError(400, 'Roll number is required for students.');
    if (role === 'teacher' && String(body.teacherCode || '').trim() !== TEACHER_CODE) throw new HttpError(403, 'Invalid teacher invite code.');
    if (db.users.some(u => u.email === email)) throw new HttpError(409, 'An account with this email already exists.');
    const user = { id: uid('u'), name, email, role, roll: role === 'student' ? roll.slice(0, 30) : '', passwordHash: hashPassword(password) };
    db.users.push(user); persist();
    return { token: newSession(user.id), user: publicUser(user) };
  }
  if (pathname === '/api/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const key = req.socket.remoteAddress + '|' + email;
    checkRate(key);
    const user = db.users.find(u => u.email === email);
    if (!user || !checkPassword(body.password || '', user.passwordHash)) { noteFail(key); throw new HttpError(401, 'Invalid email or password.'); }
    fails.delete(key);
    return { token: newSession(user.id), user: publicUser(user) };
  }
  if (pathname === '/api/logout' && method === 'POST') {
    const t = /^Bearer\s+(\S+)/i.exec(req.headers.authorization || '');
    if (t && db.sessions[t[1]]) { delete db.sessions[t[1]]; persist(); }
    return { ok: true };
  }
  if (pathname === '/api/me' && method === 'GET') return { user: publicUser(requireUser(req)), serverTime: Date.now() };

  if (pathname === '/api/profile' && method === 'PUT') {
    const u = requireUser(req);
    const name = String(body.name || '').trim();
    if (!name) throw new HttpError(400, 'Name cannot be empty.');
    if (name.length > 80) throw new HttpError(400, 'Name is too long.');
    if (u.role === 'student') {
      const roll = String(body.roll || '').trim();
      if (!roll) throw new HttpError(400, 'Roll number is required for students.');
      u.roll = roll.slice(0, 30);
    }
    if (body.newPassword) {
      if (!checkPassword(body.currentPassword || '', u.passwordHash)) throw new HttpError(400, 'Current password is incorrect.');
      if (String(body.newPassword).length < 6) throw new HttpError(400, 'New password must be at least 6 characters.');
      u.passwordHash = hashPassword(String(body.newPassword));
    }
    u.name = name; persist();
    return { user: publicUser(u) };
  }

  /* ---- exams ---- */
  if (pathname === '/api/exams' && method === 'GET') {
    const u = requireUser(req);
    if (u.role === 'teacher') return db.exams.filter(e => e.createdBy === u.id).sort((a, b) => b.createdAt - a.createdAt);
    return db.exams.filter(e => !e.isDraft).sort((a, b) => b.createdAt - a.createdAt).map(forStudent);
  }
  if (pathname === '/api/exams' && method === 'POST') {
    const u = requireRole(req, 'teacher');
    const exam = { id: uid('e'), ...cleanExam(body), createdBy: u.id, createdAt: Date.now() };
    db.exams.push(exam); persist();
    return exam;
  }
  if ((m = pathname.match(/^\/api\/exams\/([\w-]+)$/))) {
    const u = requireUser(req);
    const idx = db.exams.findIndex(e => e.id === m[1]);
    const exam = db.exams[idx];
    if (method === 'GET') {
      if (!exam) throw new HttpError(404, 'Assessment not found.');
      if (u.role === 'teacher') { if (exam.createdBy !== u.id) throw new HttpError(403, 'Not your assessment.'); return exam; }
      if (exam.isDraft) throw new HttpError(404, 'Assessment not found.');
      return forStudent(exam);
    }
    if (u.role !== 'teacher') throw new HttpError(403, 'Only teachers can do this.');
    if (!exam) throw new HttpError(404, 'Assessment not found.');
    if (exam.createdBy !== u.id) throw new HttpError(403, 'You can only change your own assessments.');
    if (method === 'PUT') { db.exams[idx] = { ...exam, ...cleanExam(body, exam) }; persist(); return db.exams[idx]; }
    if (method === 'DELETE') { db.exams.splice(idx, 1); db.attempts = db.attempts.filter(a => a.examId !== exam.id); persist(); return { ok: true }; }
  }
  if ((m = pathname.match(/^\/api\/exams\/([\w-]+)\/(start|submit)$/)) && method === 'POST') {
    const u = requireRole(req, 'student');
    const exam = db.exams.find(e => e.id === m[1]);
    if (!exam || exam.isDraft) throw new HttpError(404, 'Assessment not found.');
    if (db.results.some(r => r.examId === exam.id && r.studentId === u.id)) throw new HttpError(409, 'You have already attempted this assessment.');
    let attempt = db.attempts.find(a => a.examId === exam.id && a.studentId === u.id);
    if (m[2] === 'start') {
      if (!attempt) { attempt = { examId: exam.id, studentId: u.id, start: Date.now() }; db.attempts.push(attempt); persist(); }
      return { start: attempt.start, now: Date.now() };
    }
    const result = grade(exam, u, body, attempt);
    db.results.push(result);
    db.attempts = db.attempts.filter(a => !(a.examId === exam.id && a.studentId === u.id));
    persist();
    return result;
  }

  /* ---- results ---- */
  if (pathname === '/api/results' && method === 'GET') {
    const u = requireUser(req);
    const mine = db.results.filter(r => u.role === 'teacher' ? r.teacherId === u.id : r.studentId === u.id);
    return mine.sort((a, b) => b.submittedAt - a.submittedAt).map(summary);
  }
  if ((m = pathname.match(/^\/api\/results\/([\w-]+)$/)) && method === 'GET') {
    const u = requireUser(req);
    const r = db.results.find(x => x.id === m[1]);
    if (!r || !(r.studentId === u.id || (u.role === 'teacher' && r.teacherId === u.id))) throw new HttpError(404, 'Result not found or you do not have access to it.');
    return r;
  }

  throw new HttpError(404, 'Not found');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 2e6) { reject(new HttpError(413, 'Request too large.')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new HttpError(400, 'Invalid JSON.')); } });
    req.on('error', reject);
  });
}

function sendJSON(res, code, data) {
  res.writeHead(code, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

/* ---------------- static frontend ---------------- */
const PAGES = new Set(['index', 'login', 'student-dashboard', 'teacher-dashboard', 'exam', 'result']);
function serveFile(res, file, status = 200) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404 Not Found'); }
    res.writeHead(status, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end('Bad request'); }

  if (pathname.startsWith('/api/')) {
    try { return sendJSON(res, 200, await handleApi(req, res, pathname)); }
    catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      return sendJSON(res, e.status || 500, { error: e instanceof HttpError ? e.message : 'Server error' });
    }
  }

  if (pathname.startsWith('/frontend/')) pathname = pathname.slice('/frontend'.length);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const clean = pathname.replace(/\/+$/, '').replace(/^\//, '');
  if (PAGES.has(clean)) pathname = '/' + clean + '.html';

  const file = path.normalize(path.join(FRONTEND, pathname));
  if (file !== FRONTEND && !file.startsWith(FRONTEND + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (err, st) => {
    if (!err && st.isFile()) return serveFile(res, file);
    const ext = path.extname(pathname);
    if (ext === '' || ext === '.html') return serveFile(res, path.join(FRONTEND, '404.html'), 404);
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404 Not Found');
  });
});

server.listen(PORT, () => console.log(`Examify running at http://localhost:${PORT}  (teacher invite code: ${TEACHER_CODE})`));
