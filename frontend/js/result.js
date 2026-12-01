/* =====================================================================
   result.js  —  Scorecard / Detailed review  (owner: feature/result-page)
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const user = Store.requireRole();            // koi bhi logged-in user
  if (!user) return;
  const { $, esc } = UI;
  UI.renderNav(user);

  const home = Store.homeFor(user);
  const back = $('backDashboardBtn');
  back.href = user.role === 'teacher' ? home + '#results' : home;
  back.textContent = '← Back to ' + (user.role === 'teacher' ? 'Teacher' : 'Student') + ' Dashboard';
  $('printBtn').addEventListener('click', () => window.print());

  const r = Store.getResult(new URLSearchParams(location.search).get('id'));
  const allowed = r && (r.studentId === user.id || (user.role === 'teacher' && r.teacherId === user.id));
  if (!allowed) {
    $('questionReviewList').innerHTML = '<div class="card" style="text-align:center;">Result not found or you do not have access to it.</div>';
    UI.toast('Result not found', 'error');
    return;
  }

  const st = UI.statusOf(r);
  $('resExamTitle').textContent = r.examTitle;
  $('resCandidateName').textContent = r.studentName;
  $('resCandidateRoll').textContent = r.studentRoll || 'N/A';
  $('resStatusBadge').textContent = st.text;
  $('resStatusBadge').className = 'badge ' + st.cls;
  $('resScore').textContent = `${r.score} / ${r.total}`;
  $('resPercentage').textContent = r.percentage + '%';
  $('resTimeTaken').textContent = UI.fmtDuration(r.timeTaken);
  $('resStrikeBadge').textContent = `${r.strikes} strike(s)`;
  $('resStrikeBadge').className = 'badge ' + (r.strikes ? 'badge-danger' : 'badge-success');
  $('resDate').textContent = UI.fmtDate(r.submittedAt);

  if ($('resNegativeCard')) {
    if (r.negativeMarking > 0) {
      $('resNegativeCard').style.display = 'block';
      $('resNegativeDeduction').textContent = `-${r.negativeDeductions || 0}`;
    } else {
      $('resNegativeCard').style.display = 'none';
    }
  }

  $('questionReviewList').innerHTML = r.questions.map((q, i) => {
    const picked = r.answers[q.id];
    const skipped = picked === undefined;
    const correct = picked === q.correct;
    const negPenalty = (!correct && !skipped && r.negativeMarking) ? r.negativeMarking : 0;
    const badge = skipped ? '<span class="badge badge-warning">Skipped</span>' : correct ? '<span class="badge badge-success">Correct</span>' : '<span class="badge badge-danger">Wrong</span>';
    const awardedText = correct ? `${q.marks} / ${q.marks}` : negPenalty > 0 ? `-${negPenalty} / ${q.marks}` : `0 / ${q.marks}`;
    return `<div class="card" style="margin-bottom:1rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:.75rem;">
        <strong>Question ${i + 1}</strong>
        <div style="display:flex;gap:.5rem;align-items:center;">${badge}<span class="badge ${correct ? 'badge-primary' : negPenalty > 0 ? 'badge-danger' : 'badge-primary'}">${awardedText}</span></div>
      </div>
      <p style="font-weight:600;margin-bottom:.75rem;">${esc(q.text)}</p>
      ${q.options.map((o, oi) => {
        let style = 'border:1px solid var(--border-color);', tag = '';
        if (oi === q.correct) { style = 'border:1px solid var(--success);background:var(--success-bg);'; tag = ' <span style="color:var(--success-text);font-weight:700;">✓ Correct answer</span>'; }
        else if (oi === picked) { style = 'border:1px solid var(--danger);background:var(--danger-bg);'; tag = ' <span style="color:var(--danger);font-weight:700;">✗ Your answer</span>'; }
        if (oi === picked && oi === q.correct) tag = ' <span style="color:var(--success-text);font-weight:700;">✓ Your answer (correct)</span>';
        return `<div style="${style}border-radius:8px;padding:.55rem .8rem;margin-bottom:.4rem;">${String.fromCharCode(65 + oi)}. ${esc(o)}${tag}</div>`;
      }).join('')}
      ${q.explanation ? `<div style="margin-top:.75rem;background:var(--bg-subtle);border-left:4px solid var(--primary);padding:.65rem .9rem;font-size:.9rem;color:var(--text-muted);">💡 <strong>Explanation:</strong> ${esc(q.explanation)}</div>` : ''}
    </div>`;
  }).join('');
});
