/* =====================================================================
   auth.js  —  Login / Register page logic  (owner: feature/login)
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const $ = UI.$;

  // Already logged in? seedha dashboard bhejo
  const existing = Store.currentUser();
  if (existing) { location.replace(Store.homeFor(existing)); return; }

  const loginForm = $('loginForm'), registerForm = $('registerForm'), errBox = $('authError');

  function showError(msg) { errBox.textContent = msg; errBox.style.display = msg ? 'block' : 'none'; }

  function switchTab(mode) {
    const isLogin = mode === 'login';
    loginForm.style.display = isLogin ? 'block' : 'none';
    registerForm.style.display = isLogin ? 'none' : 'block';
    $('tabLogin').className = 'btn btn-block ' + (isLogin ? 'btn-primary' : 'btn-secondary');
    $('tabRegister').className = 'btn btn-block ' + (isLogin ? 'btn-secondary' : 'btn-primary');
    showError('');
  }
  $('tabLogin').addEventListener('click', () => switchTab('login'));
  $('tabRegister').addEventListener('click', () => switchTab('register'));
  if (new URLSearchParams(location.search).get('mode') === 'register') switchTab('register');

  // Role = teacher -> roll number hide
  $('regRole').addEventListener('change', e => {
    $('rollGroup').style.display = e.target.value === 'student' ? 'block' : 'none';
  });

  // Demo fill
  $('fillStudent').addEventListener('click', () => { $('loginEmail').value = 'student@demo.com'; $('loginPassword').value = 'student123'; });
  $('fillTeacher').addEventListener('click', () => { $('loginEmail').value = 'teacher@demo.com'; $('loginPassword').value = 'teacher123'; });

  loginForm.addEventListener('submit', e => {
    e.preventDefault();
    try {
      const user = Store.login($('loginEmail').value, $('loginPassword').value);
      location.href = Store.homeFor(user);
    } catch (err) { showError(err.message); }
  });

  registerForm.addEventListener('submit', e => {
    e.preventDefault();
    try {
      const user = Store.register({
        name: $('regName').value, email: $('regEmail').value, password: $('regPassword').value,
        role: $('regRole').value, roll: $('regRoll').value
      });
      location.href = Store.homeFor(user);
    } catch (err) { showError(err.message); }
  });
});
