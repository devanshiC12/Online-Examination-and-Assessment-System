/* =====================================================================
   exam.js  —  Proctored Exam Room  (owner: feature/examDashboard)
   Timer, question palette, mark-for-review, anti-cheat strikes, auto-submit
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const user = Store.requireRole('student');
  if (!user) return;
  const { $, esc } = UI;
  UI.initModals();

  const MAX_STRIKES = 3;
  const examId = new URLSearchParams(location.search).get('id');
  const exam = Store.getExam(examId);
  if (!exam) { UI.toast('Assessment not found', 'error'); setTimeout(() => location.replace('student-dashboard.html'), 1200); return; }
  if (exam.isDraft) { UI.toast('This assessment is not published yet', 'warning'); setTimeout(() => location.replace('student-dashboard.html'), 1200); return; }
  if (Store.hasAttempted(exam.id, user.id)) { UI.toast('You have already attempted this assessment', 'warning'); setTimeout(() => location.replace('student-dashboard.html'), 1200); return; }

  /* ---------- Server-side timer (cannot be reset by clearing browser data) ---------- */
  let serverStart;
  try {
    const info = Store.startAttempt(exam.id);
    serverStart = Date.now() - (info.now - info.start);        // adjust for clock difference
  } catch (err) { UI.toast(err.message, 'warning'); setTimeout(() => location.replace('student-dashboard.html'), 1500); return; }

  /* ---------- Attempt state (refresh karne par answers bache rahein) ---------- */
  const KEY = `oeas_attempt_${exam.id}_${user.id}`;
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { st = null; }
  if (!st) {
    let order = exam.questions.map((_, i) => i);
    if (exam.shuffleQuestions) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    st = { start: Date.now(), answers: {}, review: [], visited: [], strikes: 0, order, fontSizeDelta: 0 };
  }
  st.start = serverStart;
  if (!st.order) st.order = exam.questions.map((_, i) => i);
  if (st.fontSizeDelta === undefined) st.fontSizeDelta = 0;
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  save();

  const Q = st.order.map(i => exam.questions[i]);
  let cur = 0, submitting = false, lastStrike = 0, paletteFilter = 'all', ignoreFocusLossUntil = 0;

  /* ---------- Header ---------- */
  $('examTopTitle').textContent = exam.title;
  $('examCategoryBadge').textContent = exam.category;
  $('studentDisplayName').textContent = user.name;
  $('studentDisplayRoll').textContent = user.roll || 'N/A';

  const isAnswered = q => st.answers[q.id] !== undefined;
  const isReview = q => st.review.includes(q.id);
  function statusClass(q, i) {
    if (isAnswered(q) && isReview(q)) return 'status-ans-review';
    if (isReview(q)) return 'status-review';
    if (isAnswered(q)) return 'status-answered';
    if (st.visited.includes(q.id)) return 'status-not-answered';
    return 'status-not-visited';
  }

  function applyFontSize() {
    const delta = st.fontSizeDelta || 0;
    const qText = $('questionBodyText');
    if (qText) qText.style.fontSize = `${1.1 + delta * 0.15}rem`;
    document.querySelectorAll('.option-label-text').forEach(el => {
      el.style.fontSize = `${0.95 + delta * 0.1}rem`;
    });
  }

  /* ---------- Rendering ---------- */
  function renderPalette() {
    const items = Q.map((q, i) => ({ q, i })).filter(item => {
      if (paletteFilter === 'answered') return isAnswered(item.q);
      if (paletteFilter === 'review') return isReview(item.q);
      if (paletteFilter === 'unanswered') return !isAnswered(item.q);
      return true;
    });
    $('questionPaletteGrid').innerHTML = items.length
      ? items.map(({ q, i }) =>
        `<button type="button" class="palette-btn ${statusClass(q, i)} ${i === cur ? 'active' : ''}" data-go="${i}">${i + 1}</button>`).join('')
      : `<div style="grid-column:1/-1;font-size:.75rem;color:var(--text-muted);text-align:center;padding:.5rem;">No questions match filter</div>`;
    const answered = Q.filter(isAnswered).length;
    $('sumAnswered').textContent = answered;
    $('sumReview').textContent = Q.filter(isReview).length;
    $('sumUnanswered').textContent = Q.length - answered;
  }

  function renderQuestion() {
    const q = Q[cur];
    if (!st.visited.includes(q.id)) { st.visited.push(q.id); save(); }
    $('questionIndexText').textContent = `Question ${cur + 1} of ${Q.length}`;
    $('questionPointsBadge').textContent = `${q.marks} ${q.marks === 1 ? 'Mark' : 'Marks'}`;
    $('questionBodyText').textContent = q.text;
    $('questionOptionsContainer').innerHTML = q.options.map((o, i) => `
      <div class="option-item ${st.answers[q.id] === i ? 'selected' : ''}" data-opt="${i}">
        <div class="option-indicator">${String.fromCharCode(65 + i)}</div>
        <div class="option-label-text">${esc(o)}</div>
      </div>`).join('');
    $('prevQuestionBtn').disabled = cur === 0;
    $('nextQuestionBtn').textContent = cur === Q.length - 1 ? 'Finish →' : 'Next Question →';
    $('reviewBtn').textContent = isReview(q) ? '⭐ Unmark Review' : '⭐ Mark for Review';
    applyFontSize();
    renderPalette();
  }

  const go = i => { cur = Math.min(Q.length - 1, Math.max(0, i)); renderQuestion(); };

  $('questionOptionsContainer').addEventListener('click', e => {
    const item = e.target.closest('[data-opt]'); if (!item) return;
    st.answers[Q[cur].id] = Number(item.dataset.opt); save(); renderQuestion();     // auto-save
  });
  $('questionPaletteGrid').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(Number(b.dataset.go)); });
  $('prevQuestionBtn').addEventListener('click', () => go(cur - 1));
  $('nextQuestionBtn').addEventListener('click', () => { if (cur === Q.length - 1) openConfirm(); else go(cur + 1); });
  $('clearBtn').addEventListener('click', () => { delete st.answers[Q[cur].id]; save(); renderQuestion(); });
  $('reviewBtn').addEventListener('click', () => {
    const id = Q[cur].id;
    st.review = isReview(Q[cur]) ? st.review.filter(x => x !== id) : [...st.review, id];
    save(); renderQuestion();
  });

  /* ---------- Timer ---------- */
  const limit = exam.duration * 60;
  const remaining = () => limit - Math.floor((Date.now() - st.start) / 1000);
  function tick() {
    if (submitting) return;
    const r = remaining();
    $('examTimer').textContent = UI.fmtClock(r);
    $('timerWrap').classList.toggle('timer-warning', r <= 300 && r > 60);
    $('timerWrap').classList.toggle('timer-danger', r <= 60);
    if (r <= 0) { UI.toast('Time is up! Submitting your answers...', 'warning'); finish(false); }
  }
  const timerId = setInterval(tick, 1000);
  tick();

  // Font controls
  if ($('fontIncrBtn')) {
    $('fontIncrBtn').addEventListener('click', () => {
      st.fontSizeDelta = Math.min(3, (st.fontSizeDelta || 0) + 1);
      save(); applyFontSize();
    });
  }
  if ($('fontDecrBtn')) {
    $('fontDecrBtn').addEventListener('click', () => {
      st.fontSizeDelta = Math.max(-2, (st.fontSizeDelta || 0) - 1);
      save(); applyFontSize();
    });
  }
  if ($('fontResetBtn')) {
    $('fontResetBtn').addEventListener('click', () => {
      st.fontSizeDelta = 0;
      save(); applyFontSize();
    });
  }

  // Palette filter chips
  const palGroup = $('paletteFilterGroup');
  if (palGroup) {
    palGroup.addEventListener('click', e => {
      const b = e.target.closest('[data-pal-filter]');
      if (!b) return;
      paletteFilter = b.dataset.palFilter;
      palGroup.querySelectorAll('button').forEach(btn => {
        btn.className = btn === b ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
        btn.style.fontSize = '.75rem';
        btn.style.padding = '.2rem .45rem';
      });
      renderPalette();
    });
  }

  // Live Proctor Webcam Toggle
  let mediaStream = null;
  const video = $('proctorVideo'), placeholder = $('proctorPlaceholder'), webcamBtn = $('toggleWebcamBtn');
  if (webcamBtn && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    webcamBtn.addEventListener('click', async () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
        if (video) video.style.display = 'none';
        if (placeholder) placeholder.style.display = 'block';
        webcamBtn.textContent = '🎥 Toggle Webcam Feed';
        UI.toast('Camera preview stopped', 'info');
      } else {
        try {
          ignoreFocusLossUntil = Date.now() + 60000;   // browser permission prompt blur ko strike na maane
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          if (video) {
            video.srcObject = mediaStream;
            video.style.display = 'block';
          }
          if (placeholder) placeholder.style.display = 'none';
          ignoreFocusLossUntil = Date.now() + 1500;
          webcamBtn.textContent = '🛑 Stop Webcam Feed';
          UI.toast('Camera proctoring active', 'success');
        } catch {
          ignoreFocusLossUntil = Date.now() + 1500;
          UI.toast('Camera permission not granted. Proctoring active in simulation mode.', 'info');
        }
      }
    });
  }

  /* ---------- Submit ---------- */
  function openConfirm() {
    const answered = Q.filter(isAnswered).length;
    $('confirmTotalQuestions').textContent = Q.length;
    $('confirmAnsweredQuestions').textContent = answered;
    $('confirmUnansweredQuestions').textContent = Q.length - answered;
    UI.openModal('submitConfirmModal');
  }
  $('finishBtn').addEventListener('click', openConfirm);
  $('submitBtn').addEventListener('click', openConfirm);
  $('confirmSubmitBtn').addEventListener('click', () => finish(false));

  function finish(disqualified) {
    if (submitting) return;
    submitting = true; clearInterval(timerId);
    if (mediaStream) {
      try { mediaStream.getTracks().forEach(t => t.stop()); } catch {}
      mediaStream = null;
    }
    try {
      const taken = Math.min(limit, Math.floor((Date.now() - st.start) / 1000));
      const result = Store.submitAttempt({ examId: exam.id, user, answers: st.answers, timeTaken: taken, strikes: st.strikes, disqualified });
      localStorage.removeItem(KEY);
      location.replace('result.html?id=' + encodeURIComponent(result.id));
    } catch (err) { submitting = false; UI.toast(err.message, 'error'); }
  }

  /* ---------- Anti-cheat ---------- */
  function renderStrikes() {
    const b = $('strikeCounterBadge');
    b.innerHTML = `🛡️ Strikes: <strong>${st.strikes}/${MAX_STRIKES}</strong>`;
    b.style.color = st.strikes ? 'var(--danger)' : '';
  }
  function strike(reason) {
    if (submitting) return;
    const now = Date.now();
    if (now - lastStrike < 1500) return;          // tab switch par blur + visibilitychange dono aate hain
    lastStrike = now;
    st.strikes++; save(); renderStrikes();
    if (st.strikes >= MAX_STRIKES) { UI.toast('3 strikes — you are disqualified.', 'error'); finish(true); return; }
    $('strikeWarningReason').textContent = reason;
    $('strikeWarningCount').textContent = `${st.strikes} of ${MAX_STRIKES}`;
    UI.openModal('strikeWarningModal');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) strike('Tab switch detected!'); });
  window.addEventListener('blur', () => { if (Date.now() < ignoreFocusLossUntil) return; strike('Exam window lost focus!'); });
  $('strikeAckBtn').addEventListener('click', () => UI.closeModal('strikeWarningModal'));

  ['copy', 'cut', 'paste', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); UI.toast('Copy / paste / right-click is disabled during the exam', 'warning', 1800); }));
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 'p', 's'].includes(e.key.toLowerCase())) e.preventDefault();
  });

  $('fullscreenBtn').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => UI.toast('Fullscreen not supported', 'warning'));
  });
  window.addEventListener('beforeunload', e => { if (!submitting) { e.preventDefault(); e.returnValue = ''; } });

  renderStrikes();
  renderQuestion();
});
