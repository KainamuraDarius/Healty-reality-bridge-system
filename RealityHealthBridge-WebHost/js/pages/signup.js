// Register a new facility: a short 3-step sign-up (type → facility → your login).
// Everything else (logo, stamp, licences, the person in charge) is finished inside the app under
// Settings → Registration & verification, which the new super admin is taken to straight away.

let SIGNUP = null; // what has been typed so far, kept while moving between the steps (memory only)
function signupState(){
  if(!SIGNUP){
    const idn = STATE.settings.identity || {}; // a facility already on this device: pre-filled
    SIGNUP = { step:1, type:idn.facilityType || '',
      fac:{ name:idn.name || '', location:idn.location || '', contact:idn.contact || '', email:idn.email || '' },
      me:{ fullName:'', contact:'', username:'' }, pw:'', pw2:'', agree:false };
  }
  return SIGNUP;
}
function leaveSignup(){ SIGNUP = null; authMode = STATE.accounts.length ? 'login' : 'welcome'; renderAuth(); window.scrollTo(0, 0); }

const SIGNUP_STEPS = ['Facility type', 'Facility details', 'Your login', 'Verification'];
function signupStepperHtml(step){
  return `<ol class="su-steps" aria-label="Registration steps">${SIGNUP_STEPS.map((lb, i)=>{
    const n = i + 1, cls = n < step ? 'done' : n === step ? 'current' : '';
    return `<li class="${cls}"${n === step ? ' aria-current="step"' : ''}><span class="su-n">${n < step ? icon('check') : n}</span><span class="su-lb">${lb}${n === 4 ? '<small>inside the app</small>' : ''}</span></li>`;
  }).join('')}</ol>`;
}
const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function renderSignupWizard(){
  const st = signupState();
  const app = document.getElementById('app');
  const t = FACILITY_TYPES[st.type];
  const typeChip = t ? `<div class="su-type-chip"><span class="type-card-ic">${icon(t.icon)}</span><span><small>Registering a</small><strong>${esc(t.label)}</strong></span><button type="button" class="btn ghost btn-sm" id="suChangeType">Change</button></div>` : '';
  let body = '';
  if(st.step === 1){
    body = `
      <span class="eyebrow">New facility · Step 1 of 3</span>
      <h1>What kind of facility are you registering?</h1>
      <p class="lead">This sets the app up for the way you work: your dashboard, the wording on screens and receipts, and the licences asked for verification.</p>
      <div class="auth-error" id="authError" role="alert"></div>
      <form id="suForm" novalidate>
        ${facilityTypeCardsHtml(st.type)}
        <div class="su-actions">
          <button type="button" class="btn ghost" id="suBack">${icon('chevronLeft')} Back</button>
          <button class="btn btn-lg" type="submit" id="suNext" ${st.type ? '' : 'disabled'}>Continue ${icon('chevronRight')}</button>
        </div>
      </form>
      <div class="auth-switch">Facility already registered on another phone or computer? <a id="toJoin" role="button" tabindex="0">Log in with your facility email</a></div>`;
  } else if(st.step === 2){
    body = `
      <span class="eyebrow">New facility · Step 2 of 3</span>
      <h1>Facility details</h1>
      <p class="lead">Just the basics. They print on your receipts and identify your facility with REALITY HEALTH SYSTEM.</p>
      ${typeChip}
      <div class="auth-error" id="authError" role="alert"></div>
      <form id="suForm" novalidate>
        <div class="form-grid cols-2">
          <div class="field span-all"><label for="rgName">Facility name</label><input type="text" id="rgName" required maxlength="200" placeholder="e.g. Hope ${t && t.kind === 'clinic' ? 'Medical Clinic' : 'Drug Shop'}" value="${esc(st.fac.name)}"><div class="field-hint">Exactly as on your operating licence.</div></div>
          <div class="field span-all"><label for="rgLocation">Location</label><input type="text" id="rgLocation" required maxlength="300" placeholder="e.g. Kamukuzi, Mbarara" value="${esc(st.fac.location)}"><div class="field-hint">Area and town. The full address is asked during verification.</div></div>
          <div class="field"><label for="rgPhone">Facility phone</label><input type="tel" id="rgPhone" inputmode="tel" required placeholder="07XX XXX XXX" value="${esc(st.fac.contact)}"></div>
          <div class="field"><label for="rgEmail">Facility email</label><input type="email" id="rgEmail" required autocomplete="email" placeholder="facility@example.com" value="${esc(st.fac.email)}"><div class="field-hint">Used to log in on other devices.</div></div>
        </div>
        <div class="su-actions">
          <button type="button" class="btn ghost" id="suBack">${icon('chevronLeft')} Back</button>
          <button class="btn btn-lg" type="submit">Continue ${icon('chevronRight')}</button>
        </div>
      </form>`;
  } else {
    body = `
      <span class="eyebrow">New facility · Step 3 of 3</span>
      <h1>Create your login</h1>
      <p class="lead">You become the facility's <strong>super admin</strong>: you see everything and create logins for your staff and up to ${MAX_ADMIN_ACCOUNTS-1} more admins.</p>
      ${typeChip}
      <div class="auth-error" id="authError" role="alert"></div>
      <form id="suForm" novalidate>
        <div class="form-grid cols-2">
          <div class="field span-all"><label for="suFullName">Your full name</label><input type="text" id="suFullName" autocomplete="name" maxlength="200" placeholder="e.g. Jane Nakato" required value="${esc(st.me.fullName)}"></div>
          <div class="field"><label for="suContact">Your phone</label><input type="tel" id="suContact" autocomplete="tel" inputmode="tel" placeholder="07XX XXX XXX" required value="${esc(st.me.contact)}"></div>
          <div class="field"><label for="suUsername">Username</label><input type="text" id="suUsername" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="100" placeholder="e.g. jnakato" required value="${esc(st.me.username)}"></div>
          ${pwField('Password', 'suPassword', { autocomplete: 'new-password', required: true, hint: 'At least 4 characters.' })}
          ${pwField('Confirm password', 'suPassword2', { autocomplete: 'new-password', required: true })}
        </div>
        <label class="perm-tick agree-tick">
          <input type="checkbox" id="rgAgree" ${st.agree ? 'checked' : ''} required>
          <span>I have read and agree to the ${policyLinksHtml()} on behalf of this facility. I will make sure our staff tell patients that their details are recorded.</span>
        </label>
        <div class="su-next-note">${icon('shield')}<span><strong>Next: verify your facility.</strong> Straight after this you add your licence details and documents in the app. It takes about 5 minutes.</span></div>
        <div class="su-actions">
          <button type="button" class="btn ghost" id="suBack">${icon('chevronLeft')} Back</button>
          <button class="btn btn-lg cta" type="submit">${icon('check')} Create account</button>
        </div>
      </form>`;
  }

  app.innerHTML = authLayout(signupStepperHtml(st.step) + body, { wide: true, xwide: st.step === 1, home: true });
  wirePasswordToggles();
  wireLinkButtons(app);
  if(st.step === 3){ document.getElementById('suPassword').value = st.pw; document.getElementById('suPassword2').value = st.pw2; }
  const errBox = document.getElementById('authError');
  const showError = (msg, focusId)=>{
    errBox.textContent = msg; errBox.classList.remove('show'); void errBox.offsetWidth; errBox.classList.add('show');
    errBox.scrollIntoView({ block:'nearest', behavior:'smooth' });
    if(focusId){ const el = document.getElementById(focusId); if(el) el.focus(); }
  };
  const val = id => document.getElementById(id).value.trim();
  const keep = ()=>{ // remember what is typed on this step before moving away
    if(st.step === 2) st.fac = { name:val('rgName'), location:val('rgLocation'), contact:val('rgPhone'), email:val('rgEmail') };
    if(st.step === 3){
      st.me = { fullName:val('suFullName'), contact:val('suContact'), username:val('suUsername') };
      st.pw = document.getElementById('suPassword').value; st.pw2 = document.getElementById('suPassword2').value;
      st.agree = document.getElementById('rgAgree').checked;
    }
  };
  const go = step => { keep(); st.step = step; renderSignupWizard(); window.scrollTo(0, 0); };

  const join = document.getElementById('toJoin');
  if(join) join.onclick = ()=>{ SIGNUP = null; authMode = 'join'; renderAuth(); };
  const change = document.getElementById('suChangeType');
  if(change) change.onclick = ()=> go(1);
  document.getElementById('suBack').onclick = ()=> st.step === 1 ? leaveSignup() : go(st.step - 1);

  const form = document.getElementById('suForm');
  if(st.step === 1){
    form.querySelectorAll('input[name="facType"]').forEach(r=> r.onchange = ()=>{ st.type = r.value; document.getElementById('suNext').disabled = false; });
    form.onsubmit = (e)=>{ e.preventDefault(); if(!st.type) return showError('Choose the kind of facility you are registering.'); go(2); };
    return;
  }
  if(st.step === 2){
    form.onsubmit = (e)=>{
      e.preventDefault(); keep();
      const f = st.fac;
      if(!f.name) return showError('Enter the facility name.', 'rgName');
      if(!f.location) return showError('Enter where the facility is.', 'rgLocation');
      if(!PHONE_RE.test(f.contact)) return showError('Enter the facility phone number, e.g. 0772 123456.', 'rgPhone');
      if(!EMAIL_RE.test(f.email)) return showError('Enter a valid facility email address.', 'rgEmail');
      go(3);
    };
    return;
  }
  form.onsubmit = async (e)=>{
    e.preventDefault(); keep();
    const { fullName, contact, username } = st.me;
    if(!fullName) return showError('Enter your full name.', 'suFullName');
    if(!PHONE_RE.test(contact)) return showError('Enter your phone number, e.g. 0772 123456.', 'suContact');
    if(username.length < 3) return showError('The username should be at least 3 characters.', 'suUsername');
    if(/\s/.test(username)) return showError('The username cannot contain spaces.', 'suUsername');
    if(findAccount(username)) return showError('That username is already taken on this device. Choose a different one.', 'suUsername');
    if(st.pw.length < 4) return showError('The password should be at least 4 characters.', 'suPassword');
    if(st.pw !== st.pw2) return showError('The passwords do not match.', 'suPassword2');
    if(!st.agree) return showError('Please read the Privacy Policy and Terms of Use, then tick the box to agree.');

    const submitBtn = form.querySelector('[type=submit]');
    submitBtn.classList.add('is-loading'); submitBtn.disabled = true;
    const isNewFacility = !STATE.settings.identity;
    const password = st.pw;
    // 1) The super admin's login. Only the very first registration on this device is the main admin.
    const account = { username, password, role:'owner', primary: STATE.accounts.length === 0, fullName, contact, email:'',
      cadre:'', position:'', createdAt:new Date().toISOString() };
    STATE.accounts.push(account);
    await saveAccounts();
    await startSession(account, password);
    // The "I agree" tick: kept on this device and sent with the facility's registration on the server.
    STATE.settings.termsPending = { version:TERMS_VERSION, acceptedAt:new Date().toISOString(), acceptedBy:fullName };
    // 2) Facility profile (+ free trial and registration notice for a brand-new facility)
    const recoveryPassword = await saveFacilityIdentity(Object.assign({ slogan:'', facilityType:st.type }, st.fac));
    if(isNewFacility){
      await startTrialLicense(st.fac.name);
      queueRegistrationEmail(recoveryPassword); // emails REALITY HEALTH SYSTEM the new facility + its secret code
    }
    SIGNUP = null;
    authMode = 'login';
    currentTab = landingTab();
    showFacilitySavedModal(recoveryPassword, ()=> render());
  };
}
