/* =====================================================================
   store.js  —  DATA LAYER  (owner: dev branch)
   Saara data browser ke localStorage me save hota hai (backend nahi chahiye).
   Baaki sabhi JS files sirf is `Store` object ke through data lete/dete hain.
   ===================================================================== */
const Store = (() => {
  const KEYS = {
    users: 'oeas_users',
    exams: 'oeas_exams',
    results: 'oeas_results',
    session: 'oeas_session',
    seeded: 'oeas_seeded_v1'
  };

  const read = (k, d) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; }
    catch { return d; }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  // Demo-level hash (real project me bcrypt + backend use hota hai)
  const hash = s => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return 'h' + (h >>> 0).toString(16);
  };
  const safeUser = u => { if (!u) return null; const { passwordHash, ...rest } = u; return rest; };

  /* ---------------- Seed (demo accounts + sample exams) ---------------- */
  function seed() {
    if (read(KEYS.seeded, false)) return;
    const teacher = { id: 'u_teacher_demo', name: 'Demo Teacher', email: 'teacher@demo.com', role: 'teacher', roll: '', passwordHash: hash('teacher123') };
    const student = { id: 'u_student_demo', name: 'Demo Student', email: 'student@demo.com', role: 'student', roll: 'CS2024001', passwordHash: hash('student123') };
    write(KEYS.users, [teacher, student]);

    const q = (text, options, correct, explanation, marks = 2) => ({ id: uid('q'), text, options, correct, marks, explanation });
    const now = Date.now();
    write(KEYS.exams, [
      {
        id: 'e_js_basics', title: 'JavaScript Fundamentals Quiz', category: 'Web Development', duration: 10, passing: 60,
        description: 'Basic concepts of JavaScript: variables, types, functions and arrays.',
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
        description: 'Stacks, queues, linked lists, trees and complexity basics.',
        createdBy: teacher.id, createdAt: now - 86400000,
        questions: [
          q('Which data structure follows the LIFO principle?', ['Queue', 'Stack', 'Array', 'Graph'], 1, 'A stack is Last-In-First-Out.'),
          q('Which data structure follows the FIFO principle?', ['Stack', 'Tree', 'Queue', 'Heap'], 2, 'A queue is First-In-First-Out.'),
          q('Time complexity of binary search on a sorted array?', ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], 1, 'Each step halves the search space, so O(log n).'),
          q('Which traversal of a BST gives sorted order?', ['Preorder', 'Postorder', 'Inorder', 'Level order'], 2, 'Inorder traversal of a BST visits nodes in ascending order.'),
          q('Which structure is best for implementing recursion call tracking?', ['Queue', 'Stack', 'Hash table', 'Graph'], 1, 'The call stack stores function calls in LIFO order.')
        ]
      }
    ]);
    write(KEYS.results, []);
    write(KEYS.seeded, true);
  }
  seed();

  /* ---------------- Auth ---------------- */
  const homeFor = u => (u && u.role === 'teacher' ? 'teacher-dashboard.html' : 'student-dashboard.html');

  function register({ name, email, password, role, roll }) {
    name = (name || '').trim(); email = (email || '').trim().toLowerCase(); roll = (roll || '').trim();
    if (!name || !email || !password) throw new Error('Please fill all required fields.');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (!['student', 'teacher'].includes(role)) throw new Error('Select a valid role.');
    if (role === 'student' && !roll) throw new Error('Roll number is required for students.');
    const users = read(KEYS.users, []);
    if (users.some(u => u.email === email)) throw new Error('An account with this email already exists.');
    const user = { id: uid('u'), name, email, role, roll: role === 'student' ? roll : '', passwordHash: hash(password) };
    users.push(user); write(KEYS.users, users);
    write(KEYS.session, { userId: user.id });
    return safeUser(user);
  }

  function login(email, password) {
    email = (email || '').trim().toLowerCase();
    const user = read(KEYS.users, []).find(u => u.email === email && u.passwordHash === hash(password || ''));
    if (!user) throw new Error('Invalid email or password.');
    write(KEYS.session, { userId: user.id });
    return safeUser(user);
  }

  const logout = () => localStorage.removeItem(KEYS.session);

  function currentUser() {
    const s = read(KEYS.session, null);
    if (!s) return null;
    return safeUser(read(KEYS.users, []).find(u => u.id === s.userId));
  }

  /** Page guard: login nahi hai -> login.html, role galat hai -> uska apna dashboard */
  function requireRole(role) {
    const u = currentUser();
    if (!u) { location.replace('login.html'); return null; }
    if (role && u.role !== role) { location.replace(homeFor(u)); return null; }
    return u;
  }

  /* ---------------- Exams ---------------- */
  const getExams = (includeDrafts = false) => read(KEYS.exams, []).filter(e => includeDrafts || !e.isDraft).sort((a, b) => b.createdAt - a.createdAt);
  const getExam = id => read(KEYS.exams, []).find(e => e.id === id) || null;
  const getExamsByTeacher = tid => read(KEYS.exams, []).filter(e => e.createdBy === tid).sort((a, b) => b.createdAt - a.createdAt);
  const totalMarks = exam => exam.questions.reduce((s, q) => s + (Number(q.marks) || 0), 0);

  function addExam(data, user) {
    if (!user || user.role !== 'teacher') throw new Error('Only teachers can create assessments.');
    if (!data.title || !data.title.trim()) throw new Error('Title is required.');
    if (!Array.isArray(data.questions) || data.questions.length === 0) throw new Error('Add at least one question.');
    data.questions.forEach((q, i) => {
      if (!q.text || !q.text.trim()) throw new Error(`Question ${i + 1}: text is empty.`);
      if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`Question ${i + 1}: at least 2 options required.`);
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) throw new Error(`Question ${i + 1}: select the correct option.`);
    });
    const exam = {
      id: uid('e'),
      title: data.title.trim(), category: (data.category || 'General').trim(),
      duration: Math.max(1, Number(data.duration) || 15), passing: Math.min(100, Math.max(1, Number(data.passing) || 60)),
      description: (data.description || '').trim(),
      negativeMarking: Math.max(0, Number(data.negativeMarking) || 0),
      shuffleQuestions: !!data.shuffleQuestions,
      isDraft: !!data.isDraft,
      createdBy: user.id, createdAt: Date.now(),
      questions: data.questions.map(q => ({ id: uid('q'), text: q.text.trim(), options: q.options, correct: q.correct, marks: Math.max(1, Number(q.marks) || 1), explanation: (q.explanation || '').trim() }))
    };
    const exams = read(KEYS.exams, []); exams.push(exam); write(KEYS.exams, exams);
    return exam;
  }

  function updateExam(id, data, user) {
    const exams = read(KEYS.exams, []);
    const idx = exams.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Assessment not found.');
    const exam = exams[idx];
    if (!user || exam.createdBy !== user.id) throw new Error('You can only edit your own assessments.');
    if (!data.title || !data.title.trim()) throw new Error('Title is required.');
    if (!Array.isArray(data.questions) || data.questions.length === 0) throw new Error('Add at least one question.');
    data.questions.forEach((q, i) => {
      if (!q.text || !q.text.trim()) throw new Error(`Question ${i + 1}: text is empty.`);
      if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`Question ${i + 1}: at least 2 options required.`);
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) throw new Error(`Question ${i + 1}: select the correct option.`);
    });
    exam.title = data.title.trim();
    exam.category = (data.category || 'General').trim();
    exam.duration = Math.max(1, Number(data.duration) || 15);
    exam.passing = Math.min(100, Math.max(1, Number(data.passing) || 60));
    exam.description = (data.description || '').trim();
    exam.negativeMarking = Math.max(0, Number(data.negativeMarking) || 0);
    exam.shuffleQuestions = !!data.shuffleQuestions;
    exam.isDraft = !!data.isDraft;
    exam.questions = data.questions.map(q => ({
      id: q.id || uid('q'),
      text: q.text.trim(),
      options: q.options,
      correct: q.correct,
      marks: Math.max(1, Number(q.marks) || 1),
      explanation: (q.explanation || '').trim()
    }));
    exams[idx] = exam;
    write(KEYS.exams, exams);
    return exam;
  }

  function deleteExam(id, user) {
    const exam = getExam(id);
    if (!exam) return false;
    if (!user || exam.createdBy !== user.id) throw new Error('You can only delete your own assessments.');
    write(KEYS.exams, read(KEYS.exams, []).filter(e => e.id !== id));
    return true;
  }

  /* ---------------- Results ---------------- */
  const getResults = () => read(KEYS.results, []).sort((a, b) => b.submittedAt - a.submittedAt);
  const getResult = id => read(KEYS.results, []).find(r => r.id === id) || null;
  const getResultsForStudent = sid => getResults().filter(r => r.studentId === sid);
  const getResultsForTeacher = tid => getResults().filter(r => r.teacherId === tid);
  const hasAttempted = (examId, sid) => read(KEYS.results, []).some(r => r.examId === examId && r.studentId === sid);

  /** Exam submit + automatic evaluation. answers = { [questionId]: optionIndex } */
  function submitAttempt({ examId, user, answers, timeTaken, strikes, disqualified }) {
    const exam = getExam(examId);
    if (!exam) throw new Error('Assessment not found.');
    if (hasAttempted(examId, user.id)) throw new Error('You have already attempted this assessment.');
    let rawScore = 0;
    let negativeDeductions = 0;
    const negVal = Math.max(0, Number(exam.negativeMarking) || 0);

    exam.questions.forEach(q => {
      const ans = answers ? answers[q.id] : undefined;
      if (ans !== undefined) {
        if (ans === q.correct) {
          rawScore += Number(q.marks) || 0;
        } else if (negVal > 0) {
          negativeDeductions += negVal;
        }
      }
    });

    const score = Math.max(0, Math.round((rawScore - negativeDeductions) * 100) / 100);
    const total = totalMarks(exam);
    const percentage = total ? Math.min(100, Math.max(0, Math.round((score / total) * 100))) : 0;
    const result = {
      id: uid('r'), examId, examTitle: exam.title, teacherId: exam.createdBy,
      studentId: user.id, studentName: user.name, studentRoll: user.roll || '',
      answers: answers || {}, score, rawScore, negativeDeductions, total, percentage,
      negativeMarking: negVal,
      passingPercentage: exam.passing,
      passed: !disqualified && percentage >= exam.passing,
      disqualified: !!disqualified,
      strikes: strikes || 0, timeTaken: Math.max(0, Math.round(timeTaken || 0)),
      submittedAt: Date.now(),
      questions: exam.questions            // snapshot (exam delete ho jaye tab bhi result dikhe)
    };
    const all = read(KEYS.results, []); all.push(result); write(KEYS.results, all);
    return result;
  }

  /* ---------------- CSV export (teacher results) ---------------- */
  function resultsToCSV(results) {
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Student', 'Roll No', 'Assessment', 'Submitted At', 'Time Taken (s)', 'Score', 'Total', 'Percentage', 'Status', 'Strikes']];
    results.forEach(r => rows.push([r.studentName, r.studentRoll, r.examTitle, new Date(r.submittedAt).toLocaleString(), r.timeTaken, r.score, r.total, r.percentage + '%', r.disqualified ? 'DISQUALIFIED' : r.passed ? 'PASS' : 'FAIL', r.strikes]));
    return rows.map(r => r.map(esc).join(',')).join('\n');
  }

  function resetDemoData() { Object.values(KEYS).forEach(k => localStorage.removeItem(k)); seed(); }

  return {
    register, login, logout, currentUser, requireRole, homeFor,
    getExams, getExam, getExamsByTeacher, addExam, updateExam, deleteExam, totalMarks,
    getResults, getResult, getResultsForStudent, getResultsForTeacher, hasAttempted, submitAttempt,
    resultsToCSV, resetDemoData
  };
})();
