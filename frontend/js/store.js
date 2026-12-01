/* =====================================================================
   store.js  —  DATA LAYER (talks to the Examify server API)
   All pages use this `Store` object. Calls are synchronous XHR so the
   page scripts stay simple; results of GET calls are cached for ~1.5s.
   Passwords, grading and permissions are enforced on the SERVER.
   ===================================================================== */
const Store = (() => {
  const TOKEN = 'oeas_token';
  const NET_ERR = 'Cannot reach the Examify server. Run "npm start" and open http://localhost:5500';

  /* ---------------- HTTP ---------------- */
  const cache = new Map();
  let meCache;                                   // undefined = not loaded, null = logged out

  function api(method, path, body) {
    if (method === 'GET') {
      const hit = cache.get(path);
      if (hit && Date.now() - hit.t < 1500) return hit.data;
    } else cache.clear();
    const xhr = new XMLHttpRequest();
    try {
      xhr.open(method, '/api' + path, false);
      xhr.setRequestHeader('Content-Type', 'application/json');
      const tok = localStorage.getItem(TOKEN);
      if (tok) xhr.setRequestHeader('Authorization', 'Bearer ' + tok);
      xhr.send(body === undefined ? null : JSON.stringify(body));
    } catch { const e = new Error(NET_ERR); e.network = true; throw e; }
    if (xhr.status === 0) { const e = new Error(NET_ERR); e.network = true; throw e; }
    let data = null;
    try { data = JSON.parse(xhr.responseText); } catch { /* non-json */ }
    if (xhr.status >= 400) {
      if (xhr.status === 401) { localStorage.removeItem(TOKEN); meCache = null; }
      const err = new Error((data && data.error) || 'Request failed (' + xhr.status + ')');
      err.status = xhr.status; throw err;
    }
    if (method === 'GET') cache.set(path, { t: Date.now(), data });
    return data;
  }
  const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

  /* ---------------- Auth ---------------- */
  const homeFor = u => (u && u.role === 'teacher' ? 'teacher-dashboard.html' : 'student-dashboard.html');

  /** Where to go after login: honour ?next= only if it is a known page the role may open */
  function landingFor(user, next) {
    const n = String(next || '');
    const page = n.split(/[?#]/)[0];
    const allowed = user.role === 'teacher' ? ['teacher-dashboard.html', 'result.html'] : ['student-dashboard.html', 'exam.html', 'result.html'];
    return allowed.includes(page) && !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(n) ? n : homeFor(user);
  }

  function startSession(res) { localStorage.setItem(TOKEN, res.token); meCache = res.user; return res.user; }

  const register = data => startSession(api('POST', '/register', data));
  const login = (email, password) => startSession(api('POST', '/login', { email, password }));
  function logout() {
    safe(() => api('POST', '/logout', {}));
    localStorage.removeItem(TOKEN); meCache = null; cache.clear();
  }
  function currentUser() {
    if (!localStorage.getItem(TOKEN)) return null;
    if (meCache !== undefined) return meCache;
    try { meCache = api('GET', '/me').user; } catch (e) { if (e.network) return null; meCache = null; }
    return meCache;
  }
  function updateProfile(data) { const r = api('PUT', '/profile', data); meCache = r.user; return r.user; }

  /** Page guard: not logged in -> login (and come back later); wrong role -> own dashboard */
  function requireRole(role) {
    const u = currentUser();
    if (!u) {
      let page = location.pathname.split('/').pop() || 'index.html';
      if (!/\.html$/.test(page)) page += '.html';
      location.replace('login.html?next=' + encodeURIComponent(page + location.search + location.hash));
      return null;
    }
    if (role && u.role !== role) { location.replace(homeFor(u)); return null; }
    return u;
  }

  /* ---------------- Exams ---------------- */
  const totalMarks = exam => exam.questions.reduce((s, q) => s + (Number(q.marks) || 0), 0);
  const getExams = () => safe(() => api('GET', '/exams'), []);                 // student: published | teacher: own
  const getExam = id => safe(() => api('GET', '/exams/' + encodeURIComponent(id)), null);
  const getExamsByTeacher = () => getExams();
  const addExam = data => api('POST', '/exams', data);
  const updateExam = (id, data) => api('PUT', '/exams/' + encodeURIComponent(id), data);
  const deleteExam = id => { api('DELETE', '/exams/' + encodeURIComponent(id)); return true; };

  /** Starts (or resumes) the server-side timer. Returns { start, now } */
  const startAttempt = examId => api('POST', '/exams/' + encodeURIComponent(examId) + '/start', {});

  /* ---------------- Results ---------------- */
  const getResults = () => safe(() => api('GET', '/results'), []);
  const getResult = id => safe(() => api('GET', '/results/' + encodeURIComponent(id)), null);
  const getResultsForStudent = sid => getResults().filter(r => r.studentId === sid);
  const getResultsForTeacher = tid => getResults().filter(r => r.teacherId === tid);
  const hasAttempted = (examId, sid) => getResultsForStudent(sid).some(r => r.examId === examId);

  /** Submit + automatic evaluation (done on the server). answers = { [questionId]: optionIndex } */
  const submitAttempt = ({ examId, answers, strikes, disqualified, timeTaken }) =>
    api('POST', '/exams/' + encodeURIComponent(examId) + '/submit', { answers, strikes, disqualified, timeTaken });

  /** Drop cached data so the next read hits the server (used by auto-refresh) */
  const refresh = () => { cache.clear(); return true; };

  /* ---------------- CSV export (teacher results) ---------------- */
  function resultsToCSV(results) {
    const esc = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = [['Student', 'Roll No', 'Assessment', 'Submitted At', 'Time Taken (s)', 'Score', 'Total', 'Percentage', 'Status', 'Strikes']];
    results.forEach(r => rows.push([r.studentName, r.studentRoll, r.examTitle, new Date(r.submittedAt).toLocaleString(), r.timeTaken, r.score, r.total, r.percentage + '%', r.disqualified ? 'DISQUALIFIED' : r.passed ? 'PASS' : 'FAIL', r.strikes]));
    return rows.map(r => r.map(esc).join(',')).join('\n');
  }

  return {
    register, login, logout, currentUser, requireRole, homeFor, landingFor, updateProfile, refresh,
    getExams, getExam, getExamsByTeacher, addExam, updateExam, deleteExam, totalMarks, startAttempt,
    getResults, getResult, getResultsForStudent, getResultsForTeacher, hasAttempted, submitAttempt, resultsToCSV
  };
})();
