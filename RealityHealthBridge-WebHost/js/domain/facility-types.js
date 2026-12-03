// Facility types (chosen at sign-up), what each needs for verification (KYC), and the
// verification state of this facility.
// The type ids must match api/lib.php FACILITY_TYPES and RHS-Admin/app/facility_types.php.

// kind: 'outlet' (sells medicines over the counter) or 'clinic' (treats patients). It decides the
// dashboard and some wording ("Customer" or "Patient").
const FACILITY_TYPE_GROUPS = [
  { id:'outlet', label:'Medicine outlets', types:[
    { id:'pharmacy',       label:'Pharmacy (retail)',             hint:'Run by a pharmacist',                                   icon:'pill' },
    { id:'drug_shop',      label:'Drug shop',                     hint:'Run by a nurse, midwife, clinical officer or similar',   icon:'package' },
    { id:'wholesale',      label:'Wholesale pharmacy / distributor', hint:'Supplies pharmacies, drug shops and clinics',         icon:'truck' },
    { id:'vet',            label:'Veterinary drug shop / agro-vet', hint:'Animal medicines and farm supplies',                  icon:'shield' },
    { id:'herbal',         label:'Herbal / complementary medicine shop', hint:'Herbal and traditional products',               icon:'gift' },
  ]},
  { id:'clinic', label:'Clinics & treatment', types:[
    { id:'medical_clinic', label:'Medical clinic',                hint:'General clinic run by a doctor or clinical officer',     icon:'stethoscope' },
    { id:'maternity',      label:'Maternity home / nursing home', hint:'Run by a midwife or nurse, incl. domiciliary clinics',   icon:'users' },
    { id:'dental',         label:'Dental clinic',                 hint:'Teeth and mouth care',                                   icon:'face' },
    { id:'eye',            label:'Eye clinic',                    hint:'Eye care and optical services',                          icon:'eye' },
    { id:'medical_centre', label:'Medical centre / polyclinic',   hint:'Several services, often with a lab and pharmacy',        icon:'building' },
  ]},
];
const FACILITY_TYPES = {};
FACILITY_TYPE_GROUPS.forEach(g=> g.types.forEach(t=>{ FACILITY_TYPES[t.id] = Object.assign({ kind:g.id, groupLabel:g.label }, t); }));

function facilityTypeId(){ return ((STATE.settings.identity || {}).facilityType) || ''; }
function facilityTypeLabel(id = facilityTypeId()){ return FACILITY_TYPES[id] ? FACILITY_TYPES[id].label : ''; }
// 'clinic' or 'outlet' (facilities that have not chosen a type yet count as outlets).
function facilityKind(){ const t = FACILITY_TYPES[facilityTypeId()]; return t ? t.kind : 'outlet'; }
const isClinic = () => facilityKind() === 'clinic';
// The person a sale is for: a patient in a clinic, a customer in a shop.
const personWord = (lower) => { const w = isClinic() ? 'Patient' : 'Customer'; return lower ? w.toLowerCase() : w; };
const walkInWord = () => isClinic() ? 'Patient' : 'Walk-in customer';

// Grouped <option>s for a <select> of facility types.
function facilityTypeOptionsHtml(selected){
  return `<option value="">Choose the type of facility…</option>` + FACILITY_TYPE_GROUPS.map(g=>
    `<optgroup label="${esc(g.label)}">${g.types.map(t=>`<option value="${t.id}" ${t.id===selected?'selected':''}>${esc(t.label)}</option>`).join('')}</optgroup>`).join('');
}
// Big tappable cards (sign-up step 1 and the one-time picker for older facilities).
function facilityTypeCardsHtml(selected, name = 'facType'){
  return FACILITY_TYPE_GROUPS.map(g=>`
    <fieldset class="type-group">
      <legend>${esc(g.label)}</legend>
      <div class="type-grid">
        ${g.types.map(t=>`
          <label class="type-card">
            <input type="radio" name="${name}" value="${t.id}" ${t.id===selected?'checked':''}>
            <span class="type-card-ic">${icon(t.icon)}</span>
            <span class="type-card-txt"><strong>${esc(t.label)}</strong><small>${esc(t.hint)}</small></span>
            <span class="type-card-tick">${icon('check')}</span>
          </label>`).join('')}
      </div>
    </fieldset>`).join('');
}

// ---------- Verification (KYC) ----------
// Documents RHS checks. `need`: true = required, false = optional; per type below.
// Regulator names are examples to guide the facility; RHS accepts any valid equivalent.
const KYC_DOC_TYPES = {
  operating_licence:     { label:'Facility operating licence' },
  practising_licence:    { label:"Practising licence of the person in charge" },
  business_registration: { label:'Business registration certificate (URSB)' },
  national_id:           { label:'National ID of the owner or person in charge' },
};
const KYC_RULES = {
  pharmacy:       { op:'NDA licence for the pharmacy premises (current year)', pr:"The pharmacist's annual practising licence" },
  drug_shop:      { op:'NDA drug shop (Class C) licence', pr:'Practising licence of the in-charge (nurse, midwife, clinical officer or pharmacy technician)' },
  wholesale:      { op:'NDA wholesale pharmacy licence', pr:"The superintendent pharmacist's annual practising licence" },
  vet:            { op:'NDA licence for the veterinary drug shop', pr:'Registration / practising licence of the veterinary in-charge' },
  herbal:         { op:'NDA licence or registration for herbal / complementary medicines', pr:'Registration of the person in charge, if they have one', prOptional:true },
  medical_clinic: { op:'Facility licence from the Medical & Dental Practitioners Council or the Allied Health Professionals Council', pr:"The in-charge's annual practising licence" },
  maternity:      { op:'Licence from the Uganda Nurses & Midwives Council for the maternity / nursing home', pr:"The in-charge midwife's or nurse's practising licence" },
  dental:         { op:'Medical & Dental Practitioners Council licence for the dental clinic', pr:"The dentist's annual practising licence" },
  eye:            { op:'Facility licence for the eye clinic', pr:"The in-charge's practising licence" },
  medical_centre: { op:'Medical & Dental Practitioners Council facility licence', pr:"The medical director's annual practising licence" },
};
// [{ id, label, hint, required }] for a facility type.
function kycDocsFor(typeId){
  const r = KYC_RULES[typeId] || { op:'Operating licence of the facility', pr:"The in-charge's practising licence" };
  return [
    { id:'operating_licence',     label:KYC_DOC_TYPES.operating_licence.label,     hint:r.op, required:true },
    { id:'practising_licence',    label:KYC_DOC_TYPES.practising_licence.label,    hint:r.pr, required:!r.prOptional },
    { id:'business_registration', label:KYC_DOC_TYPES.business_registration.label, hint:'Certificate of incorporation or business name registration', required:false },
    { id:'national_id',           label:KYC_DOC_TYPES.national_id.label,           hint:'Front of the National ID or passport photo page', required:false },
  ];
}
// Details asked on the verification page (saved as kyc_details on the facility).
const KYC_FIELDS = ['licenceNo','district','address','tin','inChargeName','inChargeCadre','inChargeRegNo','inChargePhone'];
function kycRequiredFields(typeId){
  const req = ['licenceNo','district','address','inChargeName','inChargeCadre'];
  if(!(KYC_RULES[typeId] && KYC_RULES[typeId].prOptional)) req.push('inChargeRegNo');
  return req;
}

// Facilities registered before verification started are treated as verified (the server marks
// them verified too: database update 8). This covers the time before that reaches the device.
const KYC_START = '2026-12-04';

// This facility's verification: { state:'needed'|'submitted'|'verified'|'rejected', ... }.
function kycState(){
  const k = STATE.settings.kyc || {};
  const out = Object.assign({ details:{} }, k);
  if(k.status === 'verified') out.state = 'verified';
  else if(k.status === 'rejected' && !(k.submittedAt && k.reviewedAt && k.submittedAt > k.reviewedAt)) out.state = 'rejected';
  else if(k.submittedAt) out.state = 'submitted';
  else if(STATE.settings.facilityCreatedAt && STATE.settings.facilityCreatedAt < KYC_START) out.state = 'verified';
  else out.state = 'needed';
  return out;
}
// The app is limited to finishing registration until KYC is submitted (or fixed after a rejection).
function kycBlocksApp(){
  if(!STATE.settings.identity) return false;
  const s = kycState().state;
  return s === 'needed' || s === 'rejected';
}
// A facility registered with the old sign-up has no type yet: its super admin picks one once.
function needsFacilityType(){ return !!STATE.settings.identity && !facilityTypeId(); }

// KYC documents uploaded for this facility, by doc_type (newest first).
function kycDocuments(docType){
  return liveRows('facility_documents').filter(d=>d.kind === 'certificate' && d.doc_type === docType)
    .sort((a,b)=> a.created_at < b.created_at ? 1 : -1);
}
// { done, total, missing:[labels] } for the verification checklist.
function kycProgress(details, typeId){
  const missing = [];
  const fieldLabels = { licenceNo:'Operating licence number', district:'District', address:'Physical address', inChargeName:'Name of the person in charge', inChargeCadre:'Cadre of the person in charge', inChargeRegNo:'Professional registration number' };
  if(!typeId) missing.push('Facility type');
  kycRequiredFields(typeId).forEach(f=>{ if(!String((details || {})[f] || '').trim()) missing.push(fieldLabels[f]); });
  kycDocsFor(typeId).filter(d=>d.required).forEach(d=>{ if(!kycDocuments(d.id).length) missing.push(d.label); });
  return { missing, complete: missing.length === 0 };
}
