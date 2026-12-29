// Registration & verification (KYC): Settings → "Registration & verification".
// A new facility finishes its registration here: licence details, the person in charge and the
// licence documents. Until it is submitted (or fixed after a rejection) the app opens only this
// page (js/app/shell.js). REALITY HEALTH SYSTEM then verifies or rejects it on the admin site.
// Also here: the screens for staff while the facility is not ready, and the one-time facility
// type picker for facilities that registered before types existed.

const KYC_STATE_INFO = {
  needed:    { label:'Not submitted',            tone:'warning', icon:'alert' },
  submitted: { label:'Waiting for verification', tone:'info',    icon:'clock' },
  verified:  { label:'Verified',                 tone:'success', icon:'checkCircle' },
  rejected:  { label:'Changes needed',           tone:'danger',  icon:'xCircle' },
};
function kycChipHtml(state = kycState().state){
  const i = KYC_STATE_INFO[state];
  return `<span class="kyc-chip ${i.tone}">${icon(i.icon)}${i.label}</span>`;
}
// What the form shows: an unsent draft on this device, else what was last submitted.
function kycDraft(){
  const k = kycState();
  return Object.assign({}, k.details || {}, STATE.settings.kycDraft || {});
}
let _kycDraftTimer = null;
function saveKycDraftSoon(draft){
  STATE.settings.kycDraft = draft;
  clearTimeout(_kycDraftTimer);
  _kycDraftTimer = setTimeout(()=> saveSettings(), 400);
}

// ---------- Settings tab ----------
function settingsKycHtml(){
  const k = kycState(), st = k.state;
  const typeId = facilityTypeId();
  const editable = isSuperAdmin() && st !== 'verified';
  const d = editable ? kycDraft() : (k.details || {});
  const prog = kycProgress(d, typeId);
  const docs = kycDocsFor(typeId);
  const reqTotal = 1 + kycRequiredFields(typeId).length + docs.filter(x=>x.required).length;
  const pct = Math.round((reqTotal - prog.missing.length) / reqTotal * 100);
  const by = k.reviewedBy ? ` by ${esc(k.reviewedBy)}` : '';
  const head = {
    needed:    ['Finish registering your facility', isSuperAdmin() ? 'Share any licence details or documents you have. Every item is optional, and you can submit now and add more later. You can use the app as soon as you submit; REALITY HEALTH SYSTEM then checks what you provided.' : 'The super admin finishes this part.'],
    submitted: ['Thank you, your details are with us', `Submitted ${esc(fmtDate(k.submittedAt))}. REALITY HEALTH SYSTEM is checking your documents; you can keep working meanwhile. ${isSuperAdmin() ? 'You can still correct something and submit again.' : ''}`],
    verified:  ['Your facility is verified', `Checked by REALITY HEALTH SYSTEM${k.reviewedAt ? ' on ' + esc(fmtDate(k.reviewedAt)) : ''}. Your licences stay on file under Stamp &amp; certificates; add renewed licences there each year.`],
    rejected:  ['Please correct your registration', 'REALITY HEALTH SYSTEM could not verify the facility yet. Fix what is asked below and submit again.'],
  }[st];
  return `
  <section class="panel kyc-hero ${KYC_STATE_INFO[st].tone}">
    <span class="kyc-hero-ic">${icon(KYC_STATE_INFO[st].icon)}</span>
    <div class="kyc-hero-txt">
      ${kycChipHtml(st)}
      <h2>${head[0]}</h2>
      <p>${head[1]}</p>
      ${editable ? `<div class="kyc-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Registration complete"><i style="width:${pct}%"></i></div>
      <small class="subtle">${prog.complete ? 'Everything required is filled in.' : `${prog.missing.length} required item${prog.missing.length === 1 ? '' : 's'} left`}</small>` : ''}
    </div>
  </section>
  ${st === 'rejected' && k.note ? alertBox(`<span class="alert-title">What to correct</span>${esc(k.note)}<br><small class="subtle">Reviewed${by}${k.reviewedAt ? ' on ' + esc(fmtDate(k.reviewedAt)) : ''}.</small>`, 'danger', 'message') : ''}
  ${st === 'verified' && k.note ? alertBox(esc(k.note), 'info', 'message') : ''}
  ${editable ? kycFormHtml(d, typeId, docs, prog, st) : kycSummaryHtml(d, typeId, docs)}`;
}

function kycFormHtml(d, typeId, docs, prog, st){
  const me = currentAccount() || {};
  const isMe = d.inChargeName && me.fullName && d.inChargeName.trim().toLowerCase() === me.fullName.trim().toLowerCase();
  const f = (id, label, opts = {}) => `<div class="field${opts.span ? ' span-all' : ''}">
      <label for="ky_${id}">${label}${opts.optional ? ' <span class="label-opt">(optional)</span>' : ''}</label>
      <input type="${opts.type || 'text'}" id="ky_${id}" data-kyc="${id}" maxlength="200" value="${esc(d[id] || '')}" placeholder="${esc(opts.ph || '')}"${opts.mode ? ` inputmode="${opts.mode}"` : ''}>
      ${opts.hint ? `<div class="field-hint">${opts.hint}</div>` : ''}</div>`;
  const regOptional = !kycRequiredFields(typeId).includes('inChargeRegNo');
  return `
  <form id="kycForm" novalidate>
    <section class="panel">
      <div class="card-header"><h2><span class="step-n">1</span> Facility</h2></div>
      <div class="form-grid cols-2">
        <div class="field span-all"><label for="kyType">Type of facility</label><select id="kyType">${facilityTypeOptionsHtml(typeId)}</select>
          <div class="field-hint">Changes the dashboard and the documents asked below. It is fixed once your facility is verified.</div></div>
        ${f('licenceNo', 'Operating licence number', { optional:true, ph:'As printed on your licence', hint:'The number on the licence you upload below, if available.' })}
        ${f('district', 'District', { optional:true, ph:'e.g. Mbarara' })}
        ${f('address', 'Physical address', { optional:true, span:true, ph:'e.g. Plot 12, High Street, Kamukuzi ward', hint:'Plot, street, village or cell: enough for someone to find you.' })}
        ${f('tin', 'TIN', { optional:true, ph:'URA tax identification number', mode:'numeric' })}
      </div>
    </section>

    <section class="panel">
      <div class="card-header"><h2><span class="step-n">2</span> Person in charge</h2><span class="hint">The qualified person responsible for the facility</span></div>
      <label class="perm-tick"><input type="checkbox" id="kyIsMe" ${isMe ? 'checked' : ''}><span>That's me (${esc(me.fullName || session.username)})</span></label>
      <div class="form-grid cols-2">
        ${f('inChargeName', 'Full name', { optional:true, ph:'e.g. Jane Nakato' })}
        <div class="field"><label for="ky_inChargeCadre">Cadre / qualification <span class="label-opt">(optional)</span></label>
          ${comboHtml({ id:'ky_inChargeCadre', name:'inChargeCadre', groups:CADRES, aliases:CADRE_ALIASES, extra:[], placeholder:'Type e.g. pharmacist, nurse, clinical officer', value:d.inChargeCadre || '' })}</div>
        ${f('inChargeRegNo', 'Professional registration / licence number', { optional:regOptional, ph:'From their council or board' })}
        ${f('inChargePhone', 'Phone', { optional:true, type:'tel', mode:'tel', ph:'07XX XXX XXX' })}
      </div>
    </section>

    <section class="panel">
      <div class="card-header"><h2><span class="step-n">3</span> Documents <span class="label-opt">(all optional)</span></h2><span class="hint">Clear photos or PDF, up to 2 MB each</span></div>
      <ul class="kyc-docs">${docs.map(kycDocSlotHtml).join('')}</ul>
    </section>

    <section class="panel kyc-submit">
      <div class="card-header"><h2><span class="step-n">4</span> ${st === 'submitted' ? 'Update your submission' : 'Submit for verification'}</h2></div>
      <p class="small subtle">Every detail and document above is optional. Submit what you have; you can add or update information later.</p>
      <label class="perm-tick agree-tick"><input type="checkbox" id="kyConfirm"><span>I confirm that these details and documents are true and belong to this facility.</span></label>
      <button class="btn cta btn-lg" type="submit" ${prog.complete ? '' : 'disabled'}>${icon('shield')} ${st === 'submitted' ? 'Submit again' : st === 'rejected' ? 'Submit corrections' : 'Submit for verification'}</button>
      <p class="xsmall subtle mt-2">Works offline too: it is sent with the next sync. Your documents are seen only by REALITY HEALTH SYSTEM (${`<a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy Policy</a>`}).</p>
    </section>
  </form>`;
}

function kycDocSlotHtml(slot){
  const doc = kycDocuments(slot.id)[0];
  const tag = slot.required ? '<span class="tag low plain">Required</span>' : '<span class="tag info plain">Optional</span>';
  return `<li class="kyc-doc ${doc ? 'has-file' : ''}">
    <span class="kyc-doc-ic">${icon(doc ? 'checkCircle' : 'fileText')}</span>
    <div class="kyc-doc-main">
      <strong>${esc(slot.label)} ${tag}</strong>
      <small>${esc(slot.hint)}</small>
      ${doc ? `<small class="kyc-doc-file">${icon(doc.mime === 'application/pdf' ? 'fileText' : 'eye')} ${esc(doc.file_name || 'File')} · ${fileSizeText(num(doc.size_bytes))}${doc.synced === 1 ? '' : ' · <span class="text-warning">not uploaded yet</span>'}</small>` : ''}
    </div>
    <div class="row-actions">
      ${doc ? `<button type="button" class="btn small secondary" data-kyc-view="${doc.id}">${icon('eye')} View</button>` : ''}
      <label class="btn small ${doc || !slot.required ? 'secondary' : ''}" for="kyDoc_${slot.id}">${icon('upload')} ${doc ? 'Replace' : 'Upload'}</label>
      <input type="file" id="kyDoc_${slot.id}" data-kyc-doc="${slot.id}" accept="image/*,application/pdf,.pdf" hidden>
    </div>
  </li>`;
}

// Read-only view: other admins, and everyone once the facility is verified.
function kycSummaryHtml(d, typeId, docs){
  const row = (label, v)=> `<div><dt>${label}</dt><dd>${v ? esc(v) : '<span class="subtle">—</span>'}</dd></div>`;
  return `
  <section class="panel">
    <div class="card-header"><h2>${icon('building')} Registration details</h2>${isSuperAdmin() ? '' : `<span class="hint">${icon('lock')} The super admin manages this</span>`}</div>
    <dl class="acct-details">
      ${row('Type of facility', facilityTypeLabel(typeId))}${row('Operating licence no.', d.licenceNo)}${row('District', d.district)}${row('Physical address', d.address)}${row('TIN', d.tin)}
      ${row('Person in charge', d.inChargeName)}${row('Cadre', d.inChargeCadre)}${row('Registration no.', d.inChargeRegNo)}${row('Phone', d.inChargePhone)}
    </dl>
    ${kycState().state === 'verified' ? `<p class="xsmall subtle">To change verified details or the facility type, contact REALITY HEALTH SYSTEM (${esc(RHS_PHONE)}).</p>` : ''}
  </section>
  <section class="panel">
    <div class="card-header"><h2>${icon('fileText')} Documents</h2></div>
    <ul class="kyc-docs">${docs.map(slot=>{
      const doc = kycDocuments(slot.id)[0];
      return `<li class="kyc-doc ${doc ? 'has-file' : ''}"><span class="kyc-doc-ic">${icon(doc ? 'checkCircle' : 'fileText')}</span>
        <div class="kyc-doc-main"><strong>${esc(slot.label)}</strong><small>${doc ? esc(doc.file_name || 'File') + ' · added ' + esc(fmtDate(doc.created_at)) : 'Not provided'}</small></div>
        ${doc ? `<div class="row-actions"><button type="button" class="btn small secondary" data-kyc-view="${doc.id}">${icon('eye')} View</button></div>` : ''}</li>`;
    }).join('')}</ul>
  </section>`;
}

function wireSettingsKyc(){
  document.querySelectorAll('[data-kyc-view]').forEach(b=> b.onclick = ()=> openFacilityDocument(b.dataset.kycView));
  const form = document.getElementById('kycForm');
  if(!form) return;
  wireCombos(form);
  const readDraft = ()=>{
    const d = kycDraft();
    KYC_FIELDS.forEach(k=>{ const el = document.getElementById('ky_' + k); if(el) d[k] = el.value.trim(); });
    return d;
  };
  // Remember what is typed (on this device) so nothing is lost before submitting.
  const onEdit = (e)=>{ if(e.target.matches('[data-kyc], #ky_inChargeCadre')){ const d = readDraft(); saveKycDraftSoon(d); refreshKycChecklist(d); } };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  const isMe = document.getElementById('kyIsMe');
  isMe.onchange = ()=>{
    const me = currentAccount() || {};
    if(isMe.checked){
      document.getElementById('ky_inChargeName').value = me.fullName || '';
      if(me.cadre) document.getElementById('ky_inChargeCadre').value = me.cadre;
      if(me.contact) document.getElementById('ky_inChargePhone').value = me.contact;
    }
    saveKycDraftSoon(readDraft());
    renderKycKeepScroll();
  };

  document.getElementById('kyType').onchange = async (e)=>{
    const v = e.target.value;
    if(!v || v === facilityTypeId()) return;
    saveKycDraftSoon(readDraft());
    STATE.settings.identity.facilityType = v;
    STATE.settings.identity.profileUpdatedAt = nowIso();
    await saveSettings();
    toast(`Facility type set to ${facilityTypeLabel(v)}.`, 'success');
    render();
  };

  document.querySelectorAll('[data-kyc-doc]').forEach(inp=> inp.onchange = async ()=>{
    const f = inp.files[0]; inp.value = '';
    if(!f) return;
    const slot = kycDocsFor(facilityTypeId()).find(s=>s.id === inp.dataset.kycDoc);
    const older = kycDocuments(slot.id);
    try{
      const doc = await readCertificateFile(f);
      // Before verification a new file replaces the old one; afterwards both are kept (history).
      if(kycState().state !== 'verified') for(const o of older) await removeFacilityDocument(o.id);
      await addFacilityDocument(Object.assign(doc, { title:slot.label, doc_type:slot.id }));
      toast(`${slot.label} added.`, 'success');
    }catch(err){ toast(err.message, 'error'); }
    saveKycDraftSoon(readDraft());
    renderKycKeepScroll();
  });

  form.onsubmit = async (e)=>{
    e.preventDefault();
    const d = readDraft();
    const prog = kycProgress(d, facilityTypeId());
    if(!prog.complete){ toast('Choose the facility type before submitting.', 'error'); return; }
    if(!document.getElementById('kyConfirm').checked){ toast('Tick the box to confirm the details are true.', 'error'); return; }
    const btn = form.querySelector('[type=submit]');
    btn.classList.add('is-loading'); btn.disabled = true;
    // The super admin who is the person in charge: keep their cadre on their login too.
    const me = currentAccount();
    if(me && isMe.checked && d.inChargeCadre && !me.cadre){ me.cadre = d.inChargeCadre; await saveAccounts(); }
    const k = STATE.settings.kyc || {};
    STATE.settings.kyc = Object.assign({}, k, { details:d, submittedAt:nowIso(), status: k.status === 'verified' ? 'verified' : 'submitted' });
    delete STATE.settings.kycDraft;
    await saveSettings();
    openModal(`
      <div class="kyc-done">${icon('checkCircle')}</div>
      <h2>Submitted for verification</h2>
      <p>Thank you. REALITY HEALTH SYSTEM will check your details and documents and let you know here. <strong>You can start using the app now.</strong></p>
      <p class="xsmall subtle">If anything needs correcting, you will see what to fix on this page.</p>
      <div class="modal-actions"><button class="btn cta" type="button" id="kycDoneBtn">${icon('home')} Go to my dashboard</button></div>`);
    document.getElementById('kycDoneBtn').onclick = ()=>{ closeModal(); currentTab = landingTab(); render(); };
  };
}
// Re-draw the page after a change without jumping back to the top.
function renderKycKeepScroll(){ const y = window.scrollY; renderTabContent(); renderTabs(); window.scrollTo(0, y); }
// Update the "Still needed" list and the submit button as fields are filled in.
function refreshKycChecklist(d){
  const prog = kycProgress(d, facilityTypeId());
  const btn = document.querySelector('#kycForm [type=submit]');
  if(btn) btn.disabled = !prog.complete;
  const box = document.querySelector('.kyc-missing');
  if(prog.complete && box) box.remove();
  else if(!prog.complete){
    const html = `<strong>Still needed:</strong><ul>${prog.missing.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>`;
    if(box) box.innerHTML = html;
    else { const sec = document.querySelector('.kyc-submit .card-header'); if(sec) sec.insertAdjacentHTML('afterend', `<div class="kyc-missing">${html}</div>`); }
  }
}

// ---------- Screens shown instead of the app ----------
// Staff and other admins while the super admin has not submitted the registration yet.
function renderKycWaitScreen(){
  const rejected = kycState().state === 'rejected';
  const m = mainAdmin();
  return authLayout(`
    <span class="eyebrow">${rejected ? 'Registration needs corrections' : 'Almost ready'}</span>
    <h1>${rejected ? 'Your facility must correct its registration' : 'Your facility is finishing its registration'}</h1>
    ${alertBox(`The super admin${m ? ` (<strong>${esc(m.fullName || m.username)}</strong>)` : ''} needs to ${rejected ? 'correct and resubmit' : 'submit'} the facility's licence details under <strong>Settings → Registration &amp; verification</strong>. The app opens for everyone as soon as that is done.`, 'info', 'shield')}
    <button class="btn secondary w-full" id="kycWaitLogout" type="button">${icon('logout')} Log out</button>
  `);
}
function attachKycWaitScreenHandlers(){
  document.getElementById('kycWaitLogout').onclick = doLogout;
}

// One time, for facilities registered before facility types: the super admin picks the type.
function renderFacilityTypePicker(){
  return authLayout(`
    <span class="eyebrow">One quick question</span>
    <h1>What kind of facility is ${esc(STATE.settings.identity.name)}?</h1>
    <p class="lead">Reality Health Bridge now sets itself up for each kind of facility: the dashboard, the wording and the documents asked. Choose yours once; it takes a second.</p>
    <form id="typePickForm" novalidate>
      ${facilityTypeCardsHtml('', 'pickType')}
      <div class="su-actions"><span></span><button class="btn btn-lg" type="submit" id="typePickSave" disabled>${icon('check')} Save and continue</button></div>
    </form>
  `, { wide: true, xwide: true });
}
function attachFacilityTypePickerHandlers(){
  const form = document.getElementById('typePickForm');
  let picked = '';
  form.querySelectorAll('input[name="pickType"]').forEach(r=> r.onchange = ()=>{ picked = r.value; document.getElementById('typePickSave').disabled = false; });
  form.onsubmit = async (e)=>{
    e.preventDefault();
    if(!picked) return;
    STATE.settings.identity.facilityType = picked;
    STATE.settings.identity.profileUpdatedAt = nowIso();
    await saveSettings();
    toast(`Saved: ${facilityTypeLabel(picked)}.`, 'success');
    currentTab = landingTab();
    render();
  };
}
