/* =====================================================================
   student.js  —  Student Dashboard  (owner: feature/login)
   Available exams, lobby modal, history table, metrics
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const user = Store.requireRole('student');
  if (!user) return;
  const { $, esc } = UI;
  UI.initModals();
  UI.renderNav(user);

  $('studentName').textContent = user.name;
  $('studentRoll').textContent = 'Roll No: ' + (user.roll || 'N/A');

  let selectedExam = null;
  let historyFilter = 'all';

  function renderMetrics() {
    const mine = Store.getResultsForStudent(user.id);
    const completed = mine.length;
    const avg = completed ? Math.round(mine.reduce((s, r) => s + r.percentage, 0) / completed) : 0;
    const passRate = completed ? Math.round((mine.filter(r => r.passed).length / completed) * 100) : 0;
    $('metricCompleted').textContent = completed;
    $('metricAvgScore').textContent = avg + '%';
    $('metricPassRate').textContent = passRate + '%';
    renderTopicMastery(mine);
  }

  function renderTopicMastery(results) {
    const box = $('topicMasteryContainer');
    if (!box) return;
    if (!results.length) {
      box.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:1.5rem;">
        Complete your first assessment to unlock topic &amp; skill mastery insights! 🚀
      </div>`;
      return;
    }
    const cats = {};
    results.forEach(r => {
      const cat = r.category || 'General';
      if (!cats[cat]) cats[cat] = { total: 0, sum: 0, best: 0, passed: 0 };
      cats[cat].total++;
      cats[cat].sum += r.percentage;
      cats[cat].best = Math.max(cats[cat].best, r.percentage);
      if (r.passed) cats[cat].passed++;
    });

    box.innerHTML = Object.keys(cats).map(cat => {
      const d = cats[cat];
      const avg = Math.round(d.sum / d.total);
      const badgeCls = avg >= 80 ? 'badge-success' : avg >= 60 ? 'badge-purple' : 'badge-warning';
      const label = avg >= 80 ? '🌟 Advanced' : avg >= 60 ? '👍 Proficient' : '⚠️ Needs Review';
      return `<div class="card" style="display:flex;flex-direction:column;gap:.6rem;padding:1.25rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:1.05rem;">${esc(cat)}</strong>
          <span class="badge ${badgeCls}">${label}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:.85rem;color:var(--text-muted);">
          <span>Average: <strong>${avg}%</strong></span>
          <span>Best: <strong>${d.best}%</strong></span>
          <span>Attempts: <strong>${d.total}</strong></span>
        </div>
        <div style="background:var(--bg-subtle);height:8px;border-radius:4px;overflow:hidden;margin-top:.25rem;">
          <div style="background:var(--primary);height:100%;width:${avg}%;border-radius:4px;transition:width .4s ease;"></div>
        </div>
      </div>`;
    }).join('');
  }

  function fillCategories() {
    const sel = $('examFilterCategory');
    const current = sel.value || 'all';
    const cats = [...new Set(Store.getExams().map(e => e.category))].sort();
    sel.innerHTML = '<option value="all">All Categories</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = cats.includes(current) ? current : 'all';
  }

  function renderExams() {
    const q = $('examSearchInput').value.trim().toLowerCase();
    const cat = $('examFilterCategory').value;
    const list = Store.getExams().filter(e =>
      (cat === 'all' || e.category === cat) &&
      (!q || e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)));
    const box = $('studentExamsContainer');
    if (!list.length) {
      box.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);">No assessments found.</div>';
      return;
    }
    box.innerHTML = list.map(e => {
      const done = Store.getResultsForStudent(user.id).find(r => r.examId === e.id);
      return `<div class="card card-hover" style="display:flex;flex-direction:column;gap:.75rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge badge-purple">${esc(e.category)}</span>
          ${done ? '<span class="badge badge-success">Completed</span>' : '<span class="badge badge-primary">Available</span>'}
        </div>
        <h3 style="font-size:1.15rem;font-weight:800;">${esc(e.title)}</h3>
        <p style="color:var(--text-muted);font-size:.9rem;flex:1;">${esc(e.description || 'No description provided.')}</p>
        <div style="display:flex;gap:.75rem;flex-wrap:wrap;font-size:.85rem;color:var(--text-muted);">
          <span>⏱️ ${e.duration} min</span><span>❓ ${e.questions.length} Qs</span><span>🏆 ${Store.totalMarks(e)} marks</span>
          ${e.negativeMarking ? `<span style="color:var(--danger);">⚖️ -${e.negativeMarking} neg mark</span>` : ''}
          ${e.shuffleQuestions ? `<span>🔀 Shuffled</span>` : ''}
        </div>
        ${done
          ? `<a class="btn btn-secondary btn-block" href="result.html?id=${done.id}">View Scorecard</a>`
          : `<button class="btn btn-primary btn-block" data-start="${e.id}">Start Assessment →</button>`}
      </div>`;
    }).join('');
  }

  function renderHistory() {
    const body = $('studentHistoryTableBody');
    let mine = Store.getResultsForStudent(user.id);
    if (historyFilter === 'passed') mine = mine.filter(r => r.passed && !r.disqualified);
    else if (historyFilter === 'failed') mine = mine.filter(r => !r.passed && !r.disqualified);
    else if (historyFilter === 'disqualified') mine = mine.filter(r => r.disqualified);

    if (!mine.length) {
      body.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:2rem;">No assessments found matching filter "${esc(historyFilter)}".</td></tr>`;
      return;
    }
    body.innerHTML = mine.map(r => {
      const st = UI.statusOf(r);
      return `<tr>
        <td><strong>${esc(r.examTitle)}</strong></td>
        <td>${UI.fmtDate(r.submittedAt)}</td>
        <td>${UI.fmtDuration(r.timeTaken)}</td>
        <td><strong>${r.score} / ${r.total}</strong> (${r.percentage}%)</td>
        <td><span class="badge ${st.cls}">${st.text}</span></td>
        <td><span class="badge ${r.strikes ? 'badge-danger' : 'badge-success'}">${r.strikes} strike(s)</span></td>
        <td><a class="btn btn-secondary btn-sm" href="result.html?id=${r.id}">View</a></td>
      </tr>`;
    }).join('');
  }

  // Lobby modal
  $('studentExamsContainer').addEventListener('click', e => {
    const btn = e.target.closest('[data-start]');
    if (!btn) return;
    selectedExam = Store.getExam(btn.dataset.start);
    if (!selectedExam) return;
    $('lobbyExamTitle').textContent = selectedExam.title;
    $('lobbyDuration').textContent = selectedExam.duration + ' Mins';
    $('lobbyQuestions').textContent = selectedExam.questions.length + ' Questions';
    $('lobbyTotalMarks').textContent = Store.totalMarks(selectedExam) + ' Marks';
    $('lobbyPassing').textContent = selectedExam.passing + '%';
    UI.openModal('examLobbyModal');
  });

  $('launchExamBtn').addEventListener('click', () => {
    if (selectedExam) location.href = 'exam.html?id=' + encodeURIComponent(selectedExam.id);
  });

  $('examSearchInput').addEventListener('input', renderExams);
  $('examFilterCategory').addEventListener('change', renderExams);

  const histFilterGroup = $('historyFilterGroup');
  if (histFilterGroup) {
    histFilterGroup.addEventListener('click', e => {
      const btn = e.target.closest('[data-hist-filter]');
      if (!btn) return;
      historyFilter = btn.dataset.histFilter;
      histFilterGroup.querySelectorAll('button').forEach(b => {
        b.className = b === btn ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
      });
      renderHistory();
    });
  }

  renderMetrics(); fillCategories(); renderExams(); renderHistory();

  // Pick up assessments the teacher publishes while this page is open
  const reload = () => { if (Store.refresh()) { fillCategories(); renderExams(); renderMetrics(); renderHistory(); } };
  setInterval(() => { if (!document.hidden && !document.querySelector('.modal-backdrop.active')) reload(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
});
