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
  initModals();

  /* ---------- Password Show/Hide Helper ---------- */
  function makePasswordToggle(inputEl) {
    if (!inputEl || inputEl.dataset.hasToggle) return;
    inputEl.dataset.hasToggle = 'true';
    let wrap = inputEl.closest('.password-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'password-wrap';
      inputEl.parentNode.insertBefore(wrap, inputEl);
      wrap.appendChild(inputEl);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'password-toggle-btn';
    btn.setAttribute('aria-label', 'Toggle password visibility');
    btn.setAttribute('title', 'Toggle password visibility');
    btn.innerHTML = `
      <svg class="eye-icon eye-show" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      </svg>
      <svg class="eye-icon eye-hide" style="display:none;" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
      </svg>
    `;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const isPass = inputEl.type === 'password';
      inputEl.type = isPass ? 'text' : 'password';
      const showSvg = btn.querySelector('.eye-show');
      const hideSvg = btn.querySelector('.eye-hide');
      if (showSvg && hideSvg) {
        showSvg.style.display = isPass ? 'none' : 'block';
        hideSvg.style.display = isPass ? 'block' : 'none';
      }
      inputEl.focus();
    });
    wrap.appendChild(btn);
  }

  function initPasswordToggles(root = document) {
    root.querySelectorAll('input[type="password"]:not([data-has-toggle])').forEach(makePasswordToggle);
  }

  /* ---------- Profile avatar menu (injected styles, works on every page) ---------- */
  function injectProfileStyles() {
    if (document.getElementById('profileMenuStyles')) return;
    const st = document.createElement('style');
    st.id = 'profileMenuStyles';
    st.textContent = `
      .profile-wrap{position:relative;display:flex;align-items:center;gap:.6rem;}
      .avatar-btn{width:40px;height:40px;border-radius:50%;border:2px solid var(--primary);background:linear-gradient(135deg,var(--primary),var(--purple,#8b5cf6));color:#fff;font:700 .95rem var(--font-sans,inherit);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;transition:transform .15s,box-shadow .15s;}
      .avatar-btn:hover,.avatar-btn[aria-expanded="true"]{transform:scale(1.06);box-shadow:0 0 0 4px var(--primary-light,#eef2ff);}
      .avatar-lg{width:56px;height:56px;font-size:1.25rem;cursor:default;pointer-events:none;flex-shrink:0;}
      .profile-menu{position:absolute;right:0;top:calc(100% + 10px);width:290px;background:var(--bg-card,#fff);border:1px solid var(--border-color,#e2e8f0);border-radius:14px;box-shadow:0 20px 25px -5px rgb(0 0 0/.18);padding:.6rem;z-index:1000;display:none;}
      .profile-menu.open{display:block;}
      .pm-head{display:flex;gap:.8rem;align-items:center;padding:.6rem .6rem .8rem;border-bottom:1px solid var(--border-color,#e2e8f0);margin-bottom:.4rem;}
      .pm-name{font-weight:800;color:var(--text-main);word-break:break-word;}
      .pm-sub{font-size:.8rem;color:var(--text-muted);word-break:break-all;}
      .pm-role{display:inline-block;margin-top:.25rem;font-size:.7rem;font-weight:700;padding:.1rem .5rem;border-radius:99px;background:var(--primary-light,#eef2ff);color:var(--primary);}
      .pm-item{display:flex;align-items:center;gap:.6rem;width:100%;text-align:left;background:none;border:0;border-radius:8px;padding:.6rem .7rem;font:600 .9rem var(--font-sans,inherit);color:var(--text-main);cursor:pointer;}
      .pm-item:hover{background:var(--bg-subtle,#f1f5f9);}
      .pm-item.danger{color:var(--danger,#ef4444);}
      .pm-sep{height:1px;background:var(--border-color,#e2e8f0);margin:.35rem 0;}
      .pf-field{margin-bottom:.9rem;}
      .pf-field label{display:block;font-size:.8rem;font-weight:700;color:var(--text-muted);margin-bottom:.3rem;}
      .pf-note{font-size:.8rem;color:var(--text-muted);margin:.2rem 0 .8rem;}
    `;
    document.head.appendChild(st);
  }

  const initials = name => {
    const p = String(name || '?').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  };

  function ensureProfileModal() {
    let m = $('profileModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal-backdrop'; m.id = 'profileModal';
      m.innerHTML = `
        <div class="modal-dialog" style="max-width:460px;">
          <div class="modal-header">
            <h2 class="modal-title">👤 My Profile</h2>
            <button class="modal-close" id="profileModalCloseBtn" type="button" aria-label="Close" title="Close profile">&times;</button>
          </div>
          <form id="profileForm" novalidate>
            <div class="modal-body">
              <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.2rem;">
                <div class="avatar-btn avatar-lg" id="pfAvatar"></div>
                <div><div class="pm-name" id="pfTitle"></div><span class="pm-role" id="pfRole"></span></div>
              </div>
              <div class="pf-field"><label for="pfName">Full name</label><input class="form-input" id="pfName" type="text" required></div>
              <div class="pf-field"><label for="pfEmail">Email</label><input class="form-input" id="pfEmail" type="email" disabled></div>
              <div class="pf-field" id="pfRollWrap"><label for="pfRoll">Roll number</label><input class="form-input" id="pfRoll" type="text"></div>
              <div class="pf-note">Change password (optional) — leave blank to keep the current one.</div>
              <div class="pf-field">
                <label for="pfCurPass" style="display:block;font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:0.3rem;">Current password</label>
                <input class="form-input" id="pfCurPass" type="password" placeholder="Current password" autocomplete="current-password">
              </div>
              <div class="pf-field">
                <label for="pfNewPass" style="display:block;font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:0.3rem;">New password (min 6 chars)</label>
                <input class="form-input" id="pfNewPass" type="password" placeholder="New password (min 6 chars)" autocomplete="new-password">
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="profileCancelBtn" data-close>Cancel</button>
              <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>`;
      document.body.appendChild(m);
    }

    // Direct event listener bindings to guarantee clicking the cross or cancel or backdrop always closes the profile modal
    const doClose = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      closeModal('profileModal');
    };

    const closeBtn = m.querySelector('#profileModalCloseBtn') || m.querySelector('.modal-close');
    if (closeBtn) closeBtn.onclick = doClose;

    const cancelBtn = m.querySelector('#profileCancelBtn') || m.querySelector('[data-close]');
    if (cancelBtn) cancelBtn.onclick = doClose;

    m.onclick = (e) => {
      if (e.target === m) doClose(e);
    };

    makePasswordToggle(m.querySelector('#pfCurPass'));
    makePasswordToggle(m.querySelector('#pfNewPass'));
  }

  function openProfile(user) {
    ensureProfileModal();
    const userAvatar = localStorage.getItem('oeas_avatar_' + (user.email || user.id));
    const pfAvatar = $('pfAvatar');
    if (userAvatar) {
      pfAvatar.innerHTML = `<img src="${userAvatar}" alt="${esc(user.name)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
    } else {
      pfAvatar.textContent = initials(user.name);
    }
    $('pfTitle').textContent = user.name;
    $('pfRole').textContent = user.role === 'teacher' ? 'Teacher' : 'Student';
    $('pfName').value = user.name; $('pfEmail').value = user.email; $('pfRoll').value = user.roll || '';
    $('pfRollWrap').style.display = user.role === 'student' ? 'block' : 'none';
    $('pfCurPass').value = ''; $('pfNewPass').value = '';

    // Bind escape key to close profile
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        closeModal('profileModal');
        document.removeEventListener('keydown', onEsc);
      }
    };
    document.addEventListener('keydown', onEsc);

    const form = $('profileForm');
    form.onsubmit = e => {
      e.preventDefault();
      try {
        Store.updateProfile({ name: $('pfName').value, roll: $('pfRoll').value, currentPassword: $('pfCurPass').value, newPassword: $('pfNewPass').value });
        toast('Profile updated!', 'success');
        closeModal('profileModal');
        setTimeout(() => location.reload(), 400);
      } catch (err) { toast(err.message, 'error'); }
    };
    openModal('profileModal');
  }

  function renderNav(user) {
    const box = $('navUserSection');
    if (!box || !user) return;
    injectProfileStyles();
    const isDark = getTheme() === 'dark';
    const isTeacher = user.role === 'teacher';
    const userAvatar = localStorage.getItem('oeas_avatar_' + (user.email || user.id));
    const avatarInner = userAvatar
      ? `<img src="${userAvatar}" alt="${esc(user.name)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`
      : esc(initials(user.name));

    box.innerHTML = `<div class="profile-wrap">
      <button class="btn btn-secondary btn-sm" type="button" data-theme-btn title="Toggle Dark/Light Mode">${isDark ? '☀️ Light' : '🌙 Dark'}</button>
      <button class="avatar-btn" type="button" id="avatarBtn" aria-haspopup="true" aria-expanded="false" title="${esc(user.name)}">${avatarInner}</button>
      <div class="profile-menu" id="profileMenu" role="menu">
        <div class="pm-head">
          <div class="avatar-btn avatar-lg">${avatarInner}</div>
          <div style="min-width:0;">
            <div class="pm-name">${esc(user.name)}</div>
            <div class="pm-sub">${esc(user.email)}</div>
            <span class="pm-role">${isTeacher ? 'Teacher' : 'Student' + (user.roll ? ' · ' + esc(user.roll) : '')}</span>
          </div>
        </div>
        <button class="pm-item" type="button" data-pm="profile" role="menuitem">👤 My Profile</button>
        <button class="pm-item" type="button" data-pm="home" role="menuitem">🏠 My Dashboard</button>
        <div class="pm-sep"></div>
        <button class="pm-item danger" type="button" data-pm="logout" role="menuitem">🚪 Logout</button>
      </div>
    </div>`;

    const btn = box.querySelector('#avatarBtn'), menu = box.querySelector('#profileMenu');
    const setOpen = o => { menu.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o)); };
    btn.addEventListener('click', e => { e.stopPropagation(); setOpen(!menu.classList.contains('open')); });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });

    menu.addEventListener('click', e => {
      const item = e.target.closest('[data-pm]'); if (!item) return;
      setOpen(false);
      const act = item.dataset.pm;
      if (act === 'profile') openProfile(Store.currentUser() || user);
      else if (act === 'home') location.href = Store.homeFor(user);
      else if (act === 'logout') { Store.logout(); location.href = 'login.html'; }

    });
  }

  const fmtDate = ts => new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDuration = sec => `${Math.floor(sec / 60)}m ${sec % 60}s`;
  const fmtClock = sec => { sec = Math.max(0, sec); return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); };
  const statusOf = r => r.disqualified ? { text: 'DISQUALIFIED', cls: 'badge-danger' } : r.passed ? { text: 'PASSED', cls: 'badge-success' } : { text: 'FAILED', cls: 'badge-warning' };

  return { esc, $, toast, openModal, closeModal, initModals, renderNav, fmtDate, fmtDuration, fmtClock, statusOf, getTheme, setTheme, toggleTheme, makePasswordToggle, initPasswordToggles, openProfile };
})();
