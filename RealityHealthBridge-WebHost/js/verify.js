(async function(){
  const status = document.getElementById('status');
  const intro = document.getElementById('intro');
  const details = document.getElementById('details');
  const p = new URLSearchParams(location.search);
  const type = p.get('type') || '';
  const id = p.get('id') || '';
  const show = (label, value)=>{
    const row = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label; dd.textContent = value || '—'; row.append(dt,dd); details.append(row);
  };
  if(!/^(sale|payment|lab|lab-result|clinical|expense|payroll|wholesale|vet)$/.test(type) || !/^[A-Za-z0-9_-]{1,36}$/.test(id)){
    status.className = 'mark bad'; status.textContent = 'Cannot verify';
    intro.textContent = 'This QR code does not contain a valid document reference.'; return;
  }
  const api = (window.RHB_CONFIG && window.RHB_CONFIG.API_URL) || 'api/';
  const base = new URL(api.endsWith('/') ? api : api + '/', location.href);
  try{
    const res = await fetch(new URL('verify.php', base), { method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'}, body:JSON.stringify({type,id}) });
    const data = await res.json();
    if(!res.ok || !data || !data.ok) throw new Error('request failed');
    if(data.document && data.document.integrity_error){
      status.className = 'mark bad'; status.textContent = 'Integrity check failed';
      intro.textContent = 'The saved document content does not match its server fingerprint. Do not rely on this copy.'; return;
    }
    if(!data.document || !data.document.verified){
      status.className = 'mark wait'; status.textContent = 'Not available yet';
      intro.textContent = 'This reference is not on the server yet. It may still be waiting for the facility device to sync.'; return;
    }
    const d = data.document;
    const voided = d.status === 'void', amended = d.status === 'amended';
    status.className = 'mark' + (voided ? ' bad' : amended ? ' wait' : '');
    status.textContent = voided ? 'Voided' : amended ? 'Amended' : 'Record found';
    intro.textContent = voided ? 'The issuing facility has marked this document as void.' : amended ? 'The issuing facility has amended this document. Ask for the latest version.' : 'This document reference matches a record held by the issuing facility.';
    show('Document', d.type); show('Facility', d.facility); show('Reference', d.reference); show('Issued', d.issued_at);
    if(d.current_reference) show('Current version', d.current_reference);
    if(d.fingerprint) show('Content fingerprint', d.fingerprint);
    if(d.invoice_total !== undefined){ show('Invoice total', d.invoice_total); show('Paid at issue', d.paid_at_issue); show('Balance at issue', d.balance_at_issue); }
    if(d.clinical_payment !== undefined){ show('Payment', d.clinical_payment); show('Bill reference', d.bill_reference); show('Remaining balance', d.remaining_balance); }
    if(d.expense_total !== undefined){ show('Voucher total', d.expense_total); show('Category', d.expense_category); }
    if(d.wholesale_total !== undefined) show('Order total', d.wholesale_total);
    if(d.total !== undefined){ show('Invoice total', d.total); show('Paid to date', d.paid); show('Balance', d.balance); }
    if(d.payment !== undefined){ show('Payment recorded', d.payment); show('Payment date', d.payment_date); }
    details.hidden = false;
  }catch(e){
    status.className = 'mark wait'; status.textContent = 'Could not check';
    intro.textContent = 'Connect to the internet and try scanning again.';
  }
})();
