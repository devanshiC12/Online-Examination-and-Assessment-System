/* =====================================================================
   teacher.js  —  Teacher Dashboard: assessments (owner: feature/teacher-dashboard-ui)
   Create exam modal, question builder, list/search/filter, view & delete
   (Results tab + CSV export  ->  js/teacher-results.js  [feature/result-page])
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const user = Store.requireRole('teacher');
  if (!user) return;
  const { $, esc } = UI;
  UI.initModals();
  UI.renderNav(user);
  $('instructorName').textContent = user.name;

  /* ---------- Tabs ---------- */
  function showTab(which) {
    const exams = which === 'exams';
    $('viewExamsSection').style.display = exams ? 'block' : 'none';
    $('viewResultsSection').style.display = exams ? 'none' : 'block';
    $('examsControls').style.display = exams ? 'flex' : 'none';
    $('resultsControls').style.display = exams ? 'none' : 'flex';
    $('btnTabExams').classList.toggle('active', exams);
    $('btnTabResults').classList.toggle('active', !exams);
    if (!exams) document.dispatchEvent(new Event('results:refresh'));
    history.replaceState(null, '', exams ? location.pathname + location.search : '#results');   // deep-linkable tab
  }
  $('btnTabExams').addEventListener('click', () => showTab('exams'));
  $('btnTabResults').addEventListener('click', () => showTab('results'));

  /* ---------- Exam list ---------- */
  function fillCategories() {
    const sel = $('examCategoryFilter'), current = sel.value || 'all';
    const cats = [...new Set(Store.getExamsByTeacher(user.id).map(e => e.category))].sort();
    sel.innerHTML = '<option value="all">All Categories</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = cats.includes(current) ? current : 'all';
  }

  function renderExams() {
    const q = $('searchExamInput').value.trim().toLowerCase();
    const cat = $('examCategoryFilter').value;
    const all = Store.getExamsByTeacher(user.id);
    $('statTotalExams').textContent = all.length;
    const list = all.filter(e => (cat === 'all' || e.category === cat) && (!q || e.title.toLowerCase().includes(q)));
    const box = $('teacherExamsContainer');
    if (!list.length) {
      box.innerHTML = '<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);">No assessments yet. Click “Create New Assessment”.</div>';
      return;
    }
    const results = Store.getResults();
    box.innerHTML = list.map(e => {
      const subs = results.filter(r => r.examId === e.id).length;
      return `<div class="card card-hover" style="display:flex;flex-direction:column;gap:.75rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:.5rem;align-items:center;">
            <span class="badge badge-purple">${esc(e.category)}</span>
            ${e.isDraft ? '<span class="badge badge-warning">Draft</span>' : '<span class="badge badge-success">Published</span>'}
          </div>
          <span style="font-size:.8rem;color:var(--text-muted);">${UI.fmtDate(e.createdAt)}</span>
        </div>
        <h3 style="font-size:1.15rem;font-weight:800;">${esc(e.title)}</h3>
        <p style="color:var(--text-muted);font-size:.9rem;flex:1;">${esc(e.description || 'No description provided.')}</p>
        <div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:.85rem;color:var(--text-muted);">
          <span>⏱️ ${e.duration} min</span><span>❓ ${e.questions.length} Qs</span><span>🏆 ${Store.totalMarks(e)} marks</span>
          <span>🎯 ${e.passing}% pass</span><span>👥 ${subs} submissions</span>
          ${e.negativeMarking ? `<span style="color:var(--danger);">⚖️ -${e.negativeMarking} neg mark</span>` : ''}
          ${e.shuffleQuestions ? `<span>🔀 Shuffled</span>` : ''}
        </div>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" data-view="${e.id}">View Questions</button>
          <button class="btn btn-secondary btn-sm" data-edit="${e.id}">✏️ Edit</button>
          <button class="btn btn-outline-danger btn-sm" data-delete="${e.id}">Delete</button>
        </div>
      </div>`;
    }).join('');
  }

  $('searchExamInput').addEventListener('input', renderExams);
  $('examCategoryFilter').addEventListener('change', renderExams);

  $('teacherExamsContainer').addEventListener('click', ev => {
    const v = ev.target.closest('[data-view]'), ed = ev.target.closest('[data-edit]'), d = ev.target.closest('[data-delete]');
    if (v) openPreview(Store.getExam(v.dataset.view));
    if (ed) openEdit(Store.getExam(ed.dataset.edit));
    if (d && confirm('Delete this assessment? Existing student results will remain.')) {
      try { Store.deleteExam(d.dataset.delete, user); UI.toast('Assessment deleted', 'success'); fillCategories(); renderExams(); document.dispatchEvent(new Event('results:refresh')); }
      catch (err) { UI.toast(err.message, 'error'); }
    }
  });

  function openPreview(exam) {
    if (!exam) return;
    $('viewModalTitle').textContent = exam.title;
    $('viewModalBody').innerHTML = exam.questions.map((q, i) => `
      <div style="border:1px solid var(--border-color);border-radius:8px;padding:1rem;margin-bottom:1rem;">
        <div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:.5rem;"><span>Q${i + 1}. ${esc(q.text)}</span><span class="badge badge-primary">${q.marks} mark(s)</span></div>
        <ul style="list-style:none;padding:0;margin:0;">
          ${q.options.map((o, oi) => `<li style="padding:.35rem .6rem;border-radius:6px;margin-bottom:.25rem;${oi === q.correct ? 'background:var(--success-bg);color:var(--success-text);font-weight:600;' : ''}">${String.fromCharCode(65 + oi)}. ${esc(o)}${oi === q.correct ? ' ✓' : ''}</li>`).join('')}
        </ul>
        ${q.explanation ? `<div style="margin-top:.5rem;font-size:.85rem;color:var(--text-muted);">💡 ${esc(q.explanation)}</div>` : ''}
      </div>`).join('');
    UI.openModal('viewQuestionsModal');
  }

  /* ---------- Create / Edit exam modal & question builder ---------- */
  const qBox = $('questionsListContainer');
  let radioSeq = 0;

  function renumber() {
    [...qBox.children].forEach((el, i) => { el.querySelector('[data-qnum]').textContent = 'Question ' + (i + 1); });
  }

  function addQuestion(qData = null) {
    const name = 'correct_' + (++radioSeq);
    const div = document.createElement('div');
    div.className = 'q-builder';
    if (qData && qData.id) div.dataset.qid = qData.id;
    div.style.cssText = 'border:1px solid var(--border-color);border-radius:10px;padding:1rem;margin-bottom:1rem;background:var(--bg-card);';
    const opts = qData && Array.isArray(qData.options) ? qData.options : ['', '', '', ''];
    const corr = qData && Number.isInteger(qData.correct) ? qData.correct : 0;
    div.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem;">
        <strong data-qnum>Question</strong>
        <button type="button" class="btn btn-outline-danger btn-sm" data-remove>Remove</button>
      </div>
      <div class="form-group"><textarea class="form-textarea" rows="2" data-f="text" placeholder="Type the question here...">${qData ? esc(qData.text) : ''}</textarea></div>
      <div style="font-size:.8rem;color:var(--text-muted);margin-bottom:.4rem;">Options (select the radio of the correct answer)</div>
      ${[0, 1, 2, 3].map(i => `
        <div style="display:flex;align-items:center;gap:.5rem;margin-bottom:.4rem;">
          <input type="radio" name="${name}" value="${i}" ${i === corr ? 'checked' : ''}>
          <input type="text" class="form-input" data-f="opt" placeholder="Option ${String.fromCharCode(65 + i)}" value="${opts[i] ? esc(opts[i]) : ''}">
        </div>`).join('')}
      <div style="display:grid;grid-template-columns:120px 1fr;gap:.75rem;margin-top:.5rem;">
        <input type="number" class="form-input" data-f="marks" value="${qData ? (Number(qData.marks) || 2) : 2}" min="1" title="Marks">
        <input type="text" class="form-input" data-f="explanation" placeholder="Explanation shown on the result page (optional)" value="${qData && qData.explanation ? esc(qData.explanation) : ''}">
      </div>`;
    qBox.appendChild(div);
    renumber();
  }

  qBox.addEventListener('click', e => {
    if (e.target.closest('[data-remove]')) {
      if (qBox.children.length === 1) return UI.toast('At least one question is required', 'warning');
      e.target.closest('.q-builder').remove(); renumber();
    }
  });

  function openCreate() {
    $('createExamForm').reset();
    $('editingExamId').value = '';
    $('createModalHeading').textContent = 'Create New Online Assessment';
    $('saveExamSubmitBtn').textContent = 'Save & Publish Assessment';
    qBox.innerHTML = '';
    addQuestion();
    UI.openModal('createExamModal');
  }

  function openEdit(exam) {
    if (!exam) return;
    $('createExamForm').reset();
    $('editingExamId').value = exam.id;
    $('createModalHeading').textContent = 'Edit Online Assessment';
    $('saveExamSubmitBtn').textContent = 'Update Assessment';
    $('examTitleInput').value = exam.title;
    $('examCategoryInput').value = exam.category;
    $('examDurationInput').value = exam.duration;
    $('examPassingInput').value = exam.passing;
    $('examNegativeInput').value = String(exam.negativeMarking || 0);
    $('examShuffleInput').checked = !!exam.shuffleQuestions;
    $('examDraftInput').checked = !!exam.isDraft;
    $('examDescriptionInput').value = exam.description || '';
    qBox.innerHTML = '';
    exam.questions.forEach(q => addQuestion(q));
    UI.openModal('createExamModal');
  }

  function collectQuestions() {
    return [...qBox.children].map((el, i) => {
      const optInputs = [...el.querySelectorAll('[data-f="opt"]')];
      const radios = [...el.querySelectorAll('input[type="radio"]')];
      const checkedIdx = radios.findIndex(r => r.checked);
      const options = [], map = {};
      optInputs.forEach((inp, idx) => { const v = inp.value.trim(); if (v) { map[idx] = options.length; options.push(v); } });
      if (!(checkedIdx in map)) throw new Error(`Question ${i + 1}: the selected correct option is empty.`);
      return {
        id: el.dataset.qid || undefined,
        text: el.querySelector('[data-f="text"]').value, options, correct: map[checkedIdx],
        marks: el.querySelector('[data-f="marks"]').value, explanation: el.querySelector('[data-f="explanation"]').value
      };
    });
  }

  $('openCreateBtn').addEventListener('click', openCreate);
  $('addQuestionBtn').addEventListener('click', () => addQuestion());

  $('createExamForm').addEventListener('submit', e => {
    e.preventDefault();
    try {
      const editingId = $('editingExamId').value;
      const payload = {
        title: $('examTitleInput').value, category: $('examCategoryInput').value,
        duration: $('examDurationInput').value, passing: $('examPassingInput').value,
        negativeMarking: $('examNegativeInput').value,
        shuffleQuestions: $('examShuffleInput').checked,
        isDraft: $('examDraftInput').checked,
        description: $('examDescriptionInput').value, questions: collectQuestions()
      };
      if (editingId) {
        Store.updateExam(editingId, payload, user);
        UI.toast('Assessment updated successfully!', 'success');
      } else {
        Store.addExam(payload, user);
        UI.toast(payload.isDraft ? 'Assessment saved as draft!' : 'Assessment published!', 'success');
      }
      UI.closeModal('createExamModal');
      fillCategories(); renderExams();
      document.dispatchEvent(new Event('results:refresh'));
    } catch (err) { UI.toast(err.message, 'error'); }
  });

  fillCategories(); renderExams();
  showTab(location.hash === '#results' ? 'results' : 'exams');
  window.addEventListener('hashchange', () => showTab(location.hash === '#results' ? 'results' : 'exams'));
});
