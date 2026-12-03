// Login / sign-up screen.

function roleHintPicker(){
  return `
    <div class="field">
      <span class="label" id="liRoleLabel">Log in as <span class="label-opt">— choose one</span></span>
      <div class="role-pick" role="radiogroup" aria-labelledby="liRoleLabel">
        <input type="radio" name="liRole" id="liRoleOwner" value="owner"><label for="liRoleOwner">${icon('shield')}<strong>Admin</strong></label>
        <input type="radio" name="liRole" id="liRoleStaff" value="staff"><label for="liRoleStaff">${icon('user')}<strong>Staff</strong></label>
      </div>
    </div>`;
}
function selectedRoleHint(){
  const r = document.querySelector('input[name="liRole"]:checked');
  return r ? r.value : '';
}

function renderAuth(){
  const app = document.getElementById('app');
  // A device with no facility on it yet cannot use the normal login: start with the welcome choice.
  if(authMode === 'login' && STATE.accounts.length === 0) authMode = 'welcome';
  if(authMode === 'welcome' || authMode === 'home') return renderLanding();
  // The first person to register on a device becomes the facility's main admin; staff and
  // other admins get their login from an admin (Team page).
  // TODO (later): one facility per device / server accounts — registering is open for now.
  if(authMode === 'join') return renderJoinPharmacy();
  if(authMode === 'signup') return renderSignupWizard();
  const restoreLink = `
    <div class="auth-links">
      <div class="auth-switch mt-0">Have a backup file from this app? <a id="toRestorePreLogin" role="button" tabindex="0">Restore it</a></div>
    </div>
    <input type="file" id="preLoginRestoreInput" accept=".json,.txt,application/json,text/plain" hidden>`;

  const card = `
    <span class="eyebrow">Welcome back</span>
    <h1>Log in</h1>
    <p class="lead">Sign in to your facility's stock book.</p>
    <div class="auth-error" id="authError" role="alert"></div>
    ${roleHintPicker()}
    <form id="loginForm">
      <div class="field"><label for="liUsername">Username</label><input type="text" id="liUsername" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="e.g. jnakato" required></div>
      ${pwField('Password', 'liPassword', { autocomplete: 'current-password', required: true })}
      <button class="btn btn-lg" type="submit">Log in</button>
    </form>
    <p class="auth-foot">Staff member or forgotten your password? Ask your facility's admin — they create logins and reset passwords from the <strong>Team</strong> page.</p>
    <div class="register-cta">
      <div><strong>First time on this phone or computer?</strong><span>If your facility is already registered on another device, log in once with your facility email.</span></div>
      <button class="btn secondary" id="toJoinCta" type="button">${icon('download')} Log in with facility email</button>
    </div>
    <div class="register-cta">
      <div><strong>New facility?</strong><span>Register your pharmacy, drug shop or clinic and become its admin.</span></div>
      <button class="btn secondary" id="toSignup" type="button">${icon('building')} Register your facility</button>
    </div>
    ${restoreLink}
  `;

  app.innerHTML = authLayout(card, { home: true });
  wirePasswordToggles();
  wireLinkButtons(app);
  const errBox = document.getElementById('authError');
  function showError(msg){ errBox.textContent = msg; errBox.classList.remove('show'); void errBox.offsetWidth; errBox.classList.add('show'); errBox.scrollIntoView({ block:'nearest', behavior:'smooth' }); }

  const toLogin = document.getElementById('toLogin');
  if(toLogin) toLogin.onclick = ()=>{ authMode = STATE.accounts.length ? 'login' : 'welcome'; renderAuth(); };
  ['toJoin','toJoinCta'].forEach(id=>{ const el = document.getElementById(id); if(el) el.onclick = ()=>{ authMode='join'; renderAuth(); }; });

  document.getElementById('toSignup').onclick = ()=>{ authMode='signup'; renderAuth(); };
  document.getElementById('loginForm').onsubmit = async (e)=>{
    e.preventDefault();
    const username = document.getElementById('liUsername').value.trim();
    const password = document.getElementById('liPassword').value;
    const roleHint = selectedRoleHint();
    if(!roleHint){ showError('Choose whether you are logging in as Admin or Staff.'); return; }
    const account = findAccount(username);
    if(!account){
      showError(`“${username}” is not on this device. If your facility was registered on another phone or computer, use “Log in with facility email” below (needs internet this first time).`);
      const cta = document.getElementById('toJoinCta'); if(cta) cta.classList.add('pulse');
      return;
    }
    if(!(await checkPassword(account, password))){ showError('Incorrect password.'); return; }
    if(roleHint && account.role !== roleHint){
      showError(`This account is registered as ${account.role==='owner'?'Admin':'Staff'}, not ${roleHint==='owner'?'Admin':'Staff'}.`);
      return;
    }
    await startSession(account, password);
    currentTab = landingTab();   // admins land on Dashboard, staff on Sell / Dispense
    await render();
  };
  const toRestorePreLogin = document.getElementById('toRestorePreLogin');
  if(toRestorePreLogin){
    toRestorePreLogin.onclick = ()=> document.getElementById('preLoginRestoreInput').click();
    document.getElementById('preLoginRestoreInput').onchange = (e)=>{
      const file = e.target.files[0];
      if(file) restoreBackup(file);
      e.target.value = '';
    };
  }
}

// <a role="button"> links: make Enter/Space activate them like real buttons.
function wireLinkButtons(root=document){
  root.querySelectorAll('a[role="button"]').forEach(a=>{
    a.onkeydown = (e)=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); a.click(); } };
  });
}

// New phone/computer for a facility that is already on the server: log in online once with the
// facility email, download its records, then work offline like any other device.
function renderJoinPharmacy(){
  const app = document.getElementById('app');
  const hasLocal = STATE.accounts.length > 0 || STATE.sales.length > 0;
  app.innerHTML = authLayout(`
    <span class="eyebrow">Existing facility</span>
    <h1>Log in to a facility that is already set up</h1>
    <p class="lead">Use this on a new phone or computer. It needs internet this first time; the facility's records are then downloaded and the device works offline too.</p>
    ${hasLocal ? alertBox('<span class="alert-title">This device already has records</span>This device will switch to the facility\'s records from the server. Always back up your data — download a backup first if you want to keep this device\'s records.', 'warning') : ''}
    <div class="auth-error" id="authError" role="alert"></div>
    <form id="joinForm">
      <div class="field"><label for="jnEmail">Facility email</label><input type="email" id="jnEmail" autocomplete="email" required placeholder="facility@example.com"></div>
      <div class="field"><label for="jnUsername">Your username</label><input type="text" id="jnUsername" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
      ${pwField('Your password', 'jnPassword', { autocomplete:'current-password', required:true })}
      <button class="btn btn-lg" type="submit">${icon('download')} Log in and download records</button>
    </form>
    <div class="auth-switch"><a id="joinBack" role="button" tabindex="0">← Back</a></div>
  `, { home: true });
  wirePasswordToggles();
  wireLinkButtons(app);
  const errBox = document.getElementById('authError');
  const showError = (msg)=>{ errBox.textContent = msg; errBox.classList.remove('show'); void errBox.offsetWidth; errBox.classList.add('show'); };
  document.getElementById('joinBack').onclick = ()=>{ authMode = STATE.accounts.length ? 'login' : 'welcome'; renderAuth(); window.scrollTo(0, 0); };
  document.getElementById('joinForm').onsubmit = async (e)=>{
    e.preventDefault();
    const email = document.getElementById('jnEmail').value.trim();
    const username = document.getElementById('jnUsername').value.trim();
    const password = document.getElementById('jnPassword').value;
    if(!email || !username || !password){ showError('Enter the facility email, your username and password.'); return; }
    if(!navigator.onLine){ showError('This needs internet the first time. Connect and try again.'); return; }
    const btn = e.target.querySelector('[type=submit]');
    btn.classList.add('is-loading');
    try{
      const user = await joinPharmacy(email, username, password);
      await startSession(findAccount(user.username) || user, password);
      authMode = 'login';
      currentTab = landingTab();
      toast('Welcome! The facility\'s records are on this device now.', 'success');
      await render();
    }catch(err){
      btn.classList.remove('is-loading');
      showError(err.message || 'Could not log in.');
    }
  };
}
