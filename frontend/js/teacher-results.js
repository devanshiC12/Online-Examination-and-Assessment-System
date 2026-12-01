/* =====================================================================
   teacher-results.js  —  Teacher "Student Results & Analytics" tab
   (owner: feature/result-page)
   Table, stats (submissions / avg / pass rate) aur CSV export
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const user = Store.currentUser();
  if (!user || user.role !== 'teacher') return;
  const { $, esc } = UI;

  function fillExamFilter() {
    const sel = $('resultExamFilter');
    if (!sel) return;
    const current = sel.value || 'all';
    const myExams = Store.getExamsByTeacher(user.id);
    sel.innerHTML = '<option value="all">All Assessments</option>' + myExams.map(e => `<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('');
    sel.value = myExams.some(e => e.id === current) ? current : 'all';
  }

  function renderDistribution(results) {
    const box = $('scoreDistGrid');
    if (!box) return;
    const total = results.length;
    if (!total) {
      box.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:1rem;">No data for score distribution yet.</div>';
      return;
    }
    const distinction = results.filter(r => !r.disqualified && r.percentage >= 80).length;
    const firstClass = results.filter(r => !r.disqualified && r.percentage >= 60 && r.percentage < 80).length;
    const belowPass = results.filter(r => !r.disqualified && r.percentage < 60).length;
    const disqualified = results.filter(r => r.disqualified).length;

    const tiers = [
      { label: 'Distinction (≥80%)', count: distinction, color: 'var(--success)' },
      { label: 'First Class (60-79%)', count: firstClass, color: 'var(--primary)' },
      { label: 'Below Passing (<60%)', count: belowPass, color: 'var(--warning)' },
      { label: 'Disqualified', count: disqualified, color: 'var(--danger)' }
    ];

    box.innerHTML = tiers.map(t => {
      const pct = total ? Math.round((t.count / total) * 100) : 0;
      return `<div class="card" style="padding:1rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:.85rem;color:var(--text-muted);">
          <span>${t.label}</span>
          <strong>${t.count} (${pct}%)</strong>
        </div>
        <div style="background:var(--bg-subtle);height:6px;border-radius:3px;overflow:hidden;margin-top:.5rem;">
          <div style="background:${t.color};height:100%;width:${pct}%;border-radius:3px;"></div>
        </div>
      </div>`;
    }).join('');
  }

  function getFilteredResults() {
    const all = Store.getResultsForTeacher(user.id);
    const examFilter = $('resultExamFilter') ? $('resultExamFilter').value : 'all';
    const q = $('searchResultStudentInput') ? $('searchResultStudentInput').value.trim().toLowerCase() : '';
    return all.filter(r => {
      const matchExam = examFilter === 'all' || r.examId === examFilter;
      const matchQuery = !q || (r.studentName && r.studentName.toLowerCase().includes(q)) || (r.studentRoll && r.studentRoll.toLowerCase().includes(q));
      return matchExam && matchQuery;
    });
  }

  function render() {
    fillExamFilter();
    const allResults = Store.getResultsForTeacher(user.id);
    const n = allResults.length;
    $('statTotalSubmissions').textContent = n;
    $('statAvgScore').textContent = (n ? Math.round(allResults.reduce((s, r) => s + r.percentage, 0) / n) : 0) + '%';
    $('statPassRate').textContent = (n ? Math.round(allResults.filter(r => r.passed).length / n * 100) : 0) + '%';

    const filtered = getFilteredResults();
    renderDistribution(filtered);

    const body = $('submissionsTableBody');
    if (!filtered.length) {
      body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:2rem;">No student submissions found matching the selected filters.</td></tr>';
      return;
    }
    body.innerHTML = filtered.map(r => {
      const st = UI.statusOf(r);
      return `<tr>
        <td><strong>${esc(r.studentName)}</strong><div style="font-size:.8rem;color:var(--text-muted);">${esc(r.studentRoll || 'N/A')}</div></td>
        <td>${esc(r.examTitle)}</td>
        <td>${UI.fmtDate(r.submittedAt)}</td>
        <td>${UI.fmtDuration(r.timeTaken)}</td>
        <td><strong>${r.score} / ${r.total}</strong> (${r.percentage}%)</td>
        <td><span class="badge ${st.cls}">${st.text}</span></td>
        <td><span class="badge ${r.strikes ? 'badge-danger' : 'badge-success'}">${r.strikes}</span></td>
        <td><a class="btn btn-secondary btn-sm" href="result.html?id=${r.id}">View</a></td>
      </tr>`;
    }).join('');
  }

  if ($('resultExamFilter')) $('resultExamFilter').addEventListener('change', render);
  if ($('searchResultStudentInput')) $('searchResultStudentInput').addEventListener('input', render);

  $('exportCsvBtn').addEventListener('click', () => {
    const results = getFilteredResults();
    if (!results.length) return UI.toast('No results to export', 'warning');
    const blob = new Blob(['\uFEFF' + Store.resultsToCSV(results)], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'student-results.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  document.addEventListener('results:refresh', render);
  render();
});
