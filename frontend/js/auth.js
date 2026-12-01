/* =====================================================================
   auth.js  —  Refined CareerNest-style Login & Register Logic
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const $ = UI.$;
  const params = new URLSearchParams(location.search);

  // Initialize password show/hide toggles across the page
  if (UI.initPasswordToggles) {
    UI.initPasswordToggles();
  }

  if (params.get('logout') === '1' || params.get('switch') === '1') {
    Store.logout();
  } else {
    // Already logged in? Redirect to appropriate dashboard
    const existing = Store.currentUser();
    if (existing) {
      location.replace(Store.landingFor(existing, params.get('next')));
      return;
    }
  }

  const loginSection = $('loginSection');
  const registerSection = $('registerSection');
  const loginForm = $('loginForm');
  const registerForm = $('registerForm');
  const errBox = $('authError');

  function showError(msg) {
    errBox.textContent = msg;
    errBox.style.display = msg ? 'block' : 'none';
    if (msg) errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function switchView(mode) {
    const isLogin = mode === 'login';
    loginSection.style.display = isLogin ? 'block' : 'none';
    registerSection.style.display = isLogin ? 'none' : 'block';
    showError('');
  }

  $('linkToRegister').addEventListener('click', () => switchView('register'));
  $('linkToLogin').addEventListener('click', () => switchView('login'));

  if (params.get('mode') === 'register') {
    switchView('register');
  }

  /* ---------- Login Role Selection ---------- */
  let activeLoginRole = 'student';
  const loginRoleStudent = $('loginRoleStudent');
  const loginRoleTeacher = $('loginRoleTeacher');

  function setLoginRole(role) {
    activeLoginRole = role;
    loginRoleStudent.classList.toggle('active', role === 'student');
    loginRoleTeacher.classList.toggle('active', role === 'teacher');
  }

  loginRoleStudent.addEventListener('click', () => setLoginRole('student'));
  loginRoleTeacher.addEventListener('click', () => setLoginRole('teacher'));

  /* ---------- Register Role Selection ---------- */
  const regRoleInput = $('regRole');
  const regRoleStudent = $('regRoleStudent');
  const regRoleTeacher = $('regRoleTeacher');
  const rollGroup = $('rollGroup');
  const codeGroup = $('codeGroup');

  function setRegisterRole(role) {
    regRoleInput.value = role;
    regRoleStudent.classList.toggle('active', role === 'student');
    regRoleTeacher.classList.toggle('active', role === 'teacher');
    rollGroup.style.display = role === 'student' ? 'block' : 'none';
    codeGroup.style.display = role === 'teacher' ? 'block' : 'none';
  }

  regRoleStudent.addEventListener('click', () => setRegisterRole('student'));
  regRoleTeacher.addEventListener('click', () => setRegisterRole('teacher'));

  if (params.get('role') === 'teacher') {
    setLoginRole('teacher');
    setRegisterRole('teacher');
  }

  /* ---------- Profile Photo Upload (Optional) ---------- */
  let uploadedAvatarData = null;
  const regUploadBtn = $('regUploadBtn');
  const regPhotoInput = $('regPhotoInput');
  const regAvatarPreview = $('regAvatarPreview');

  if (regUploadBtn && regPhotoInput) {
    regUploadBtn.addEventListener('click', () => regPhotoInput.click());
    regPhotoInput.addEventListener('change', () => {
      const file = regPhotoInput.files && regPhotoInput.files[0];
      if (file) {
        if (file.size > 2 * 1024 * 1024) {
          showError('Image size should be less than 2MB.');
          return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
          uploadedAvatarData = e.target.result;
          regAvatarPreview.innerHTML = `<img src="${uploadedAvatarData}" alt="Avatar Preview" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
          regUploadBtn.querySelector('span').textContent = 'Change';
        };
        reader.readAsDataURL(file);
      }
    });
  }



  /* ---------- Submit Handlers ---------- */
  loginForm.addEventListener('submit', e => {
    e.preventDefault();
    showError('');
    try {
      const email = $('loginEmail').value.trim();
      const password = $('loginPassword').value;
      if (!email || !password) {
        showError('Please enter both email and password.');
        return;
      }
      const user = Store.login(email, password);
      location.href = Store.landingFor(user, params.get('next'));
    } catch (err) {
      showError(err.message || 'Login failed. Please check your credentials.');
    }
  });

  registerForm.addEventListener('submit', e => {
    e.preventDefault();
    showError('');
    try {
      const name = $('regName').value.trim();
      const email = $('regEmail').value.trim();
      const password = $('regPassword').value;
      const role = regRoleInput.value;
      const roll = $('regRoll').value.trim();
      const teacherCode = $('regCode').value.trim();

      if (!name || !email || !password) {
        showError('Please fill in all required fields.');
        return;
      }

      if (password.length < 6) {
        showError('Password must be at least 6 characters long.');
        return;
      }

      const user = Store.register({
        name,
        email,
        password,
        role,
        roll,
        teacherCode
      });

      // Save custom profile photo if uploaded
      if (uploadedAvatarData && user) {
        try {
          localStorage.setItem('oeas_avatar_' + (user.email || user.id), uploadedAvatarData);
        } catch (e) {
          console.warn('Could not cache avatar in localStorage:', e);
        }
      }

      location.href = Store.homeFor(user);
    } catch (err) {
      showError(err.message || 'Registration failed.');
    }
  });
});
