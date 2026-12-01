/* =====================================================================
   ui.js  —  SHARED UI HELPERS  (owner: dev branch)
   toast, modal open/close, navbar user-section, formatting helpers
   ===================================================================== */
const UI = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);

  function toast(message, type = 'info', ms = 3200) {
    let box = document.querySelector('.toast-container');
    if (!box) { box = document.createElement('div'); box.className = 'toast-container'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.textContent = message;
    box.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, ms);
  }

  const openModal = id => { const m = $(id); if (m) m.classList.add('active'); };
  const closeModal = id => { const m = $(id); if (m) m.classList.remove('active'); };

  /** `.modal-close`, `[data-close]` aur backdrop click se modal band hota hai (`data-static` wale modal ko chhodkar) */
  function initModals() {
    document.addEventListener('click', e => {
      const closer = e.target.closest('.modal-close, [data-close]');
      if (closer) { const m = closer.closest('.modal-backdrop'); if (m) m.classList.remove('active'); return; }
      if (e.target.classList && e.target.classList.contains('modal-backdrop') && !e.target.hasAttribute('data-static')) e.target.classList.remove('active');
    });
  }

  /* ---------- Dark Theme Support ---------- */
  const THEME_KEY = 'oeas_theme';
  const getTheme = () => localStorage.getItem(THEME_KEY) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const setTheme = t => {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll('[data-theme-btn]').forEach(b => {
      b.innerHTML = t === 'dark' ? '☀️ Light' : '🌙 Dark';
    });
  };
  const toggleTheme = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  const initTheme = () => {
    setTheme(getTheme());
    document.addEventListener('click', e => {
      if (e.target.closest('[data-theme-btn]')) toggleTheme();
    });
  };
  initTheme();

  function renderNav(user) {
    const box = $('navUserSection');
    if (!box || !user) return;
    const isDark = getTheme() === 'dark';
    box.innerHTML = `<div class="nav-user" style="display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;">
      <button class="btn btn-secondary btn-sm" type="button" data-theme-btn title="Toggle Dark/Light Mode">${isDark ? '☀️ Light' : '🌙 Dark'}</button>
      <span class="user-badge">👤 ${esc(user.name)}</span>
      <span class="role-tag role-${esc(user.role)}">${user.role === 'teacher' ? 'Teacher' : 'Student'}</span>
      <button class="btn btn-secondary btn-sm" type="button" data-logout>Logout</button></div>`;
    box.querySelector('[data-logout]').addEventListener('click', () => { Store.logout(); location.href = 'login.html'; });
  }

  const fmtDate = ts => new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDuration = sec => `${Math.floor(sec / 60)}m ${sec % 60}s`;
  const fmtClock = sec => { sec = Math.max(0, sec); return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); };
  const statusOf = r => r.disqualified ? { text: 'DISQUALIFIED', cls: 'badge-danger' } : r.passed ? { text: 'PASSED', cls: 'badge-success' } : { text: 'FAILED', cls: 'badge-warning' };

  return { esc, $, toast, openModal, closeModal, initModals, renderNav, fmtDate, fmtDuration, fmtClock, statusOf, getTheme, setTheme, toggleTheme };
})();
