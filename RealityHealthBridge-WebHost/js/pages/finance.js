// Finance page (admins only; staff are blocked by role).
let financeDate = todayStr();
let financeWeekOf = todayStr();
let financeMonth = new Date().getMonth();
let financeYear = new Date().getFullYear();
let financePeriod = 'day'; // 'day' | 'week' | 'month'
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const expenseVouchers = () => liveRows('expense_vouchers').slice().reverse();
const payrollRecords = () => liveRows('payroll_records').slice().reverse();
const payrollInRange = (start,end) => payrollRecords().filter(p=>p.status==='issued'&&p.pay_period>=start.slice(0,7)&&p.pay_period<=end.slice(0,7));
const payrollTotal = rows => rows.reduce((n,p)=>n+(Number(p.net_pay)||0),0);
const expenseItems = row => { try { const x=JSON.parse(row?.items_json||'[]'); return Array.isArray(x)?x:[]; } catch(e) { return []; } };
const expensesInRange = (start,end) => expenseVouchers().filter(e=>e.status==='issued'&&e.expense_date>=start&&e.expense_date<=end);
const expenseVoucherTotal = rows => rows.reduce((n,e)=>n+(Number(e.total)||0),0);
const allExpenseVoucherTotal = () => expenseVoucherTotal(expenseVouchers().filter(e=>e.status==='issued'));

function moneyRow(label, value, opts={}){
  const cls = value < 0 ? 'text-danger' : (opts.neutral ? '' : 'text-success');
  return `<div class="line${opts.total?' total':''}"><span>${label}</span><span class="${cls}">${value<0?'-':''}${fmt(Math.abs(value))}</span></div>`;
}

function financePeriodPanel(key, title, startDate, endDate, dateControlsHtml){
  const exp = expenditureInRange(startDate, endDate);
  const vouchers = expensesInRange(startDate,endDate), voucherSpend=expenseVoucherTotal(vouchers);
  const payroll=payrollInRange(startDate,endDate), payrollSpend=payrollTotal(payroll);
  const inc = incomeInRange(startDate, endDate);
  const rev = revenueInRange(startDate, endDate);
  const bal = outstandingBalanceInRange(startDate, endDate);
  const profit = profitInRange(startDate, endDate);
  const net = inc - exp - voucherSpend - payrollSpend;
  const rows = batchesInRange(startDate, endDate);
  const sales = salesInRange(startDate, endDate);
  const tableId = `finSalesTable_${key}`;
  return `
  <div class="panel">
    <div class="finance-controls">${dateControlsHtml}</div>
    <div class="stats">
      ${statCard('Income received', fmt(inc), 'banknote', 'success', `${sales.length} sale(s)`)}
      ${statCard('Recorded expenses', fmt(exp+voucherSpend+payrollSpend), 'truck', 'warning', `${rows.length} stock batch(es) · ${vouchers.length} voucher(s) · ${payroll.length} payslip(s)`)}
      ${statCard(net>=0 ? 'Net profit' : 'Net loss', `${net<0?'-':''}${fmt(Math.abs(net))}`, net>=0 ? 'trendingUp' : 'trendingDown', net>=0 ? 'success' : 'danger', 'income minus recorded expenses', net>=0 ? 'good' : 'warn')}
    </div>
    <div class="summary finance-breakdown">
      ${moneyRow('Invoiced revenue (goods sold)', rev, {neutral:true})}
      ${moneyRow('Margin on goods sold', profit, {neutral:true})}
      ${moneyRow('Stock purchases', exp, {neutral:true})}
      ${moneyRow('Expense vouchers', voucherSpend, {neutral:true})}
      ${moneyRow('Payroll paid', payrollSpend, {neutral:true})}
      ${bal>0 ? moneyRow('Still owed by customers', bal, {neutral:true}) : ''}
    </div>
    <div class="grid-2 mt-5">
      <div>
        <h3>Stock received <span class="hint">${rows.length}</span></h3>
        ${rows.length===0 ? emptyState('', 'No stock received in this period.', 'truck', true) : `
        <div class="table-wrap"><table class="table-compact"><thead><tr><th>Date</th><th>Product</th><th class="num">Qty</th><th class="num">Cost</th></tr></thead><tbody>
        ${rows.map(b=>{const d=drugById(b.drugId);return `<tr><td class="nowrap mono">${b.dateReceived}</td><td>${d?esc(d.name):'—'}</td><td class="num">${b.qtyReceived}</td><td class="num">${fmt(b.qtyReceived*b.costPrice)}</td></tr>`;}).join('')}
        </tbody></table></div>`}
      </div>
      <div>
        <div class="row-between mb-3"><h3 class="mb-0">Sales made <span class="hint">${sales.length}</span></h3>
        ${sales.length ? `<button class="btn secondary small" type="button" data-print-finance-report data-start="${startDate}" data-end="${endDate}" data-title="${esc(title)} Sales Report">${icon('printer')} Print report</button>` : ''}</div>
        ${sales.length===0 ? emptyState('', 'No sales in this period.', 'receipt', true) : `
        ${salesSearchBar(tableId)}<div class="table-wrap"><table id="${tableId}" class="table-compact"><thead><tr><th>Date</th><th>Customer</th><th>Diagnosis</th><th class="num">Total</th><th class="num">Paid</th></tr></thead><tbody>
        ${sales.map(s=>`<tr><td class="nowrap mono">${s.date.slice(0,10)}</td><td><span class="cell-strong">${esc(s.buyer)||'Walk-in'}</span><span class="cell-sub">${s.patientNo ? `<span class="mono nowrap">${esc(s.patientNo)}</span>` : ''}${s.buyerContact?` · <span class="nowrap">${esc(s.buyerContact)}</span>`:''}</span></td><td>${esc(s.diagnosis)||'—'}</td><td class="num">${fmt(s.total)}</td><td class="num">${fmt(s.amountPaid!==undefined?s.amountPaid:s.total)}</td></tr>`).join('')}
        </tbody></table></div>${salesNoMatch(tableId)}`}
      </div>
    </div>
  </div>
  `;
}

function viewFinance(){
  // The super admin, and admins the super admin ticked "Finance" for; nobody else reaches this page.
  if(!can('finance')){
    return `
    <div class="panel finance-lock">
      <span class="empty-icon">${icon('lock')}</span>
      <h2>Finance is not open to you</h2>
      <p class="muted">Income, spending and profit figures are visible to the super admin, and to admins the super admin allows.</p>
    </div>
    `;
  }
  const mr = monthRange(financeMonth, financeYear);
  const thisYear = new Date().getFullYear();
  let yearOptions = '';
  for(let y=thisYear-4; y<=thisYear+1; y++) yearOptions += `<option value="${y}" ${y===financeYear?'selected':''}>${y}</option>`;
  const allVoucherSpend=allExpenseVoucherTotal();
  const allPayrollSpend=payrollTotal(payrollRecords().filter(p=>p.status==='issued'));
  const allNet = incomeAllTime() - expenditureAllTime() - allVoucherSpend - allPayrollSpend;
  const periodPill = (key,label)=> `<button class="pill ${financePeriod===key?'active':''}" type="button" data-fin-period="${key}" aria-pressed="${financePeriod===key}">${label}</button>`;

  let periodHtml = '';
  if(financePeriod==='day'){
    periodHtml = financePeriodPanel('day', financeDate===todayStr() ? 'Today' : fmtDate(financeDate), financeDate, financeDate,
      `<div class="field"><label for="financeDateInput">Date</label><input type="date" id="financeDateInput" value="${financeDate}"></div>`);
  } else if(financePeriod==='week'){
    const ws = startOfWeek(financeWeekOf), we = endOfWeek(financeWeekOf);
    periodHtml = financePeriodPanel('week', `Week ${ws} to ${we}`, ws, we,
      `<div class="field"><label for="financeWeekInput">Any date in the week</label><input type="date" id="financeWeekInput" value="${financeWeekOf}"></div>
       <div class="finance-range">${icon('calendar')} Mon ${fmtDate(ws)} – Sun ${fmtDate(we)}</div>`);
  } else {
    periodHtml = financePeriodPanel('month', `${MONTH_NAMES[financeMonth]} ${financeYear}`, mr.start, mr.end,
      `<div class="field"><label for="financeMonthInput">Month</label><select id="financeMonthInput">${MONTH_NAMES.map((m,i)=>`<option value="${i}" ${i===financeMonth?'selected':''}>${m}</option>`).join('')}</select></div>
       <div class="field"><label for="financeYearInput">Year</label><select id="financeYearInput">${yearOptions}</select></div>`);
  }

  return `
  <div class="page-head">
    <div><h2>All-time overview</h2><p>Since you started using Reality Health Bridge.</p></div>
  </div>
  <div class="stats">
    ${statCard('All-time income', fmt(incomeAllTime()), 'banknote', 'success')}
    ${statCard('All-time spending', fmt(expenditureAllTime()+allVoucherSpend+allPayrollSpend), 'truck', 'warning')}
    ${statCard(`All-time ${allNet>=0?'profit':'loss'}`, `${allNet<0?'-':''}${fmt(Math.abs(allNet))}`, allNet>=0 ? 'trendingUp' : 'trendingDown', allNet>=0 ? 'success' : 'danger', '', allNet>=0 ? 'good' : 'warn')}
    ${statCard('Owed by customers', fmt(outstandingBalanceAllTime()), 'wallet', 'violet')}
  </div>

  <div class="panel mt-5"><div class="card-header"><div><h2>${icon('receipt')} Expense vouchers</h2><p class="muted">Issue itemized payment vouchers for operating expenses. Every issued voucher has a QR integrity check.</p></div><button class="btn" id="expenseNewVoucher" type="button">${icon('plus')} New expense voucher</button></div>
    ${expenseVouchers().length?`<div class="table-wrap"><table><thead><tr><th>Voucher / date</th><th>Payee</th><th>Category</th><th>Items</th><th class="num">Total</th><th>Status</th><th></th></tr></thead><tbody>${expenseVouchers().map(e=>`<tr><td><strong class="mono">${esc(e.voucher_no)}</strong><span class="cell-sub">${esc(e.expense_date)}</span></td><td>${esc(e.payee)}</td><td>${esc(e.category)}</td><td>${expenseItems(e).map(i=>esc(i.description)).join(', ')}</td><td class="num">${fmt(e.total)}</td><td>${e.status==='void'?'Voided':'Issued'}</td><td class="actions"><button class="btn small secondary" type="button" data-expense-print="${e.id}">${icon('printer')} Print</button>${e.status==='issued'?`<button class="btn small danger-soft" type="button" data-expense-void="${e.id}">Void</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No expense vouchers yet','Record rent, utilities, supplies, laboratory reagents, or another facility expense.','receipt',true)}
  </div>

  <div class="panel mt-5"><div class="card-header"><div><h2>${icon('users')} Payroll</h2><p class="muted">Restricted to finance-authorized admins. Employee and pay details stay off the public QR verification page.</p></div><button class="btn" id="payrollNewRecord" type="button">${icon('plus')} Create payslip</button></div>
    ${payrollRecords().length?`<div class="table-wrap"><table><thead><tr><th>Payslip / period</th><th>Employee</th><th class="num">Days</th><th class="num">Net pay</th><th>Status</th><th></th></tr></thead><tbody>${payrollRecords().map(p=>`<tr><td><strong class="mono">${esc(p.payroll_no)}</strong><span class="cell-sub">${esc(p.pay_period)}</span></td><td>${esc(p.employee_name)}${p.employee_no?`<span class="cell-sub">${esc(p.employee_no)}</span>`:''}</td><td class="num">${Number(p.days_worked)||0}</td><td class="num">${fmt(p.net_pay)}</td><td>${p.status==='void'?'Voided':'Issued'}</td><td class="actions"><button class="btn small secondary" type="button" data-payroll-print="${p.id}">${icon('printer')} Print</button>${p.status==='issued'?`<button class="btn small danger-soft" type="button" data-payroll-void="${p.id}">Void</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:emptyState('No payroll records yet','Create an itemized payslip for an employee and pay period.','users',true)}
  </div>

  <div class="page-head mt-5">
    <div><h2>By period</h2><p>Pick a day, week or month to see what came in and went out.</p></div>
    <div class="pill-row mb-0" role="group" aria-label="Period">
      ${periodPill('day','Day')}${periodPill('week','Week')}${periodPill('month','Month')}
    </div>
  </div>
  ${periodHtml}
  `;
}

function wireFinance(){
  document.getElementById('expenseNewVoucher')?.addEventListener('click',openExpenseVoucherModal);
  document.querySelectorAll('[data-expense-print]').forEach(b=>b.onclick=()=>printExpenseVoucher(b.dataset.expensePrint));
  document.querySelectorAll('[data-expense-void]').forEach(b=>b.onclick=()=>voidExpenseVoucher(b.dataset.expenseVoid));
  document.getElementById('payrollNewRecord')?.addEventListener('click',openPayrollModal);
  document.querySelectorAll('[data-payroll-print]').forEach(b=>b.onclick=()=>printPayroll(b.dataset.payrollPrint));
  document.querySelectorAll('[data-payroll-void]').forEach(b=>b.onclick=()=>voidPayroll(b.dataset.payrollVoid));
  document.querySelectorAll('[data-fin-period]').forEach(p=>{
    p.onclick = ()=>{ financePeriod = p.dataset.finPeriod; renderTabContent(); };
  });
  const financeDateInput = document.getElementById('financeDateInput');
  if(financeDateInput) financeDateInput.onchange = ()=>{ financeDate = financeDateInput.value || todayStr(); renderTabContent(); };
  const financeWeekInput = document.getElementById('financeWeekInput');
  if(financeWeekInput) financeWeekInput.onchange = ()=>{ financeWeekOf = financeWeekInput.value || todayStr(); renderTabContent(); };
  const financeMonthInput = document.getElementById('financeMonthInput');
  if(financeMonthInput) financeMonthInput.onchange = ()=>{ financeMonth = Number(financeMonthInput.value); renderTabContent(); };
  const financeYearInput = document.getElementById('financeYearInput');
  if(financeYearInput) financeYearInput.onchange = ()=>{ financeYear = Number(financeYearInput.value); renderTabContent(); };
  document.querySelectorAll('[data-print-finance-report]').forEach(btn=>{
    btn.onclick = ()=>{
      const sales = salesInRange(btn.dataset.start, btn.dataset.end);
      printSalesReport(sales, btn.dataset.title);
    };
  });
}

function payrollItems(row,key){try{const v=JSON.parse(row?.[key]||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}}
function openPayrollModal(){
  const month=todayStr().slice(0,7);
  openModal(`<h2>Create payroll record</h2><p class="muted">The issued payslip is locked. Void it if it was entered in error, then issue a corrected record.</p>
    <div class="form-grid cols-2"><div class="field"><label for="prPeriod">Pay period</label><input id="prPeriod" type="month" value="${month}" required></div><div class="field"><label for="prDays">Days worked</label><input id="prDays" type="number" min="0" max="31" step="1" value="0" required></div><div class="field"><label for="prEmployeeNo">Employee number</label><input id="prEmployeeNo" maxlength="60"></div><div class="field"><label for="prEmployeeName">Employee name</label><input id="prEmployeeName" maxlength="200" required></div><div class="field"><label for="prMethod">Payment method</label><select id="prMethod"><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="bank">Bank</option><option value="other">Other</option></select></div><div class="field"><label for="prReference">Payment reference</label><input id="prReference" maxlength="100"></div></div>
    <div class="grid-2 mt-4"><section><h3>Earnings</h3><div id="prEarnings"></div><button class="btn small secondary mt-2" type="button" id="prAddEarning">${icon('plus')} Add earning</button></section><section><h3>Deductions</h3><div id="prDeductions"></div><button class="btn small secondary mt-2" type="button" id="prAddDeduction">${icon('plus')} Add deduction</button></section></div>
    <div class="summary mt-4"><div class="line"><span>Gross pay</span><strong id="prGross">${fmt(0)}</strong></div><div class="line"><span>Deductions</span><strong id="prDeduct">${fmt(0)}</strong></div><div class="line total"><span>Net pay</span><strong id="prNet">${fmt(0)}</strong></div></div>
    <div class="modal-actions"><button class="btn secondary" id="prCancel" type="button">Cancel</button><button class="btn" id="prIssue" type="button">Issue payslip</button></div>`,{wide:true});
  const makeLine=(target,label)=>{const host=document.getElementById(target),row=document.createElement('div');row.className='form-grid cols-2 mt-2';row.dataset.payLine='1';row.innerHTML=`<div class="field"><label>${label}</label><input data-pay-description maxlength="120" required></div><div class="field"><label>UGX</label><div class="row"><input data-pay-amount type="number" min="0" step="0.01" value="0"><button class="btn small ghost" type="button" data-pay-remove>Remove</button></div></div>`;host.append(row);row.querySelector('[data-pay-remove]').onclick=()=>{row.remove();totals();};row.querySelectorAll('input').forEach(x=>x.oninput=totals);};
  const totals=()=>{let g=0,d=0;document.querySelectorAll('#prEarnings [data-pay-line]').forEach(r=>g+=Number(r.querySelector('[data-pay-amount]').value)||0);document.querySelectorAll('#prDeductions [data-pay-line]').forEach(r=>d+=Number(r.querySelector('[data-pay-amount]').value)||0);document.getElementById('prGross').textContent=fmt(g);document.getElementById('prDeduct').textContent=fmt(d);document.getElementById('prNet').textContent=fmt(g-d);};
  makeLine('prEarnings','Earning');makeLine('prDeductions','Deduction');
  document.getElementById('prAddEarning').onclick=()=>makeLine('prEarnings','Earning');document.getElementById('prAddDeduction').onclick=()=>makeLine('prDeductions','Deduction');document.getElementById('prCancel').onclick=closeModal;
  document.getElementById('prIssue').onclick=async()=>{
    const collect=id=>Array.from(document.querySelectorAll(`#${id} [data-pay-line]`)).map(r=>({description:r.querySelector('[data-pay-description]').value.trim(),amount:Number(r.querySelector('[data-pay-amount]').value)}));
    const earnings=collect('prEarnings'),deductions=collect('prDeductions'),gross=earnings.reduce((s,x)=>s+x.amount,0),deduct=deductions.reduce((s,x)=>s+x.amount,0),period=document.getElementById('prPeriod').value,employee=document.getElementById('prEmployeeName').value.trim(),days=Number(document.getElementById('prDays').value);
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!employee||!Number.isInteger(days)||days<0||days>31||earnings.some(x=>!x.description||x.amount<0)||deductions.some(x=>!x.description||x.amount<0)||!earnings.length||gross<deduct){toast('Enter a valid pay period, employee, days worked, and matching non-negative earnings and deductions.');return;}
    const id=uuid(),stamp=nowIso(),payrollNo=`PAY-${period.replace('-','')}-${id.slice(-6).toUpperCase()}`,puts=[];
    stageRow('payroll_records',{id,payroll_no:payrollNo,pay_period:period,employee_no:document.getElementById('prEmployeeNo').value.trim(),employee_name:employee,days_worked:days,earnings_json:JSON.stringify(earnings),deductions_json:JSON.stringify(deductions),gross_pay:gross,total_deductions:deduct,net_pay:gross-deduct,method:document.getElementById('prMethod').value,reference:document.getElementById('prReference').value.trim(),status:'issued',issued_at:stamp,issued_by:session.username,approved_by:session.username},puts,stamp);
    await commitRows(puts);closeModal();renderTabContent();toast('Payslip issued.','success');printPayroll(id);
  };
}
function printPayroll(id){
  const p=ROWS.payroll_records.get(id);if(!p)return;const ident=STATE.settings.identity||{},area=document.getElementById('receiptPrintArea');if(!area)return;
  const lines=(key)=>payrollItems(p,key).map(x=>`<tr><td>${esc(x.description)}</td><td class="num">${fmt(x.amount)}</td></tr>`).join('');
  area.innerHTML=`<div class="receipt clinical-report"><div class="rc-head">${ident.logo?`<img src="${ident.logo}" alt="">`:''}<div><strong>${esc(ident.name||'Health facility')}</strong><span>${esc(ident.location||'')}</span></div></div><h2>Salary / wages payslip</h2><div class="rc-meta"><span>Reference: <strong>${esc(p.payroll_no)}</strong></span><span>Pay period: ${esc(p.pay_period)}</span></div>${p.status==='void'?'<p class="text-danger"><strong>VOID</strong></p>':''}<div class="clinical-print-field"><strong>Employee</strong><span>${esc(p.employee_name)}${p.employee_no?` · ${esc(p.employee_no)}`:''}</span></div><div class="clinical-print-field"><strong>Days worked</strong><span>${Number(p.days_worked)||0}</span></div><h3>Earnings</h3><table><tbody>${lines('earnings_json')}</tbody></table><h3>Deductions</h3><table><tbody>${lines('deductions_json')}</tbody></table><div class="summary"><div class="line"><span>Gross pay</span><strong>${fmt(p.gross_pay)}</strong></div><div class="line"><span>Total deductions</span><strong>${fmt(p.total_deductions)}</strong></div><div class="line total"><span>Net pay (UGX)</span><strong>${fmt(p.net_pay)}</strong></div></div><div class="clinical-print-field"><strong>Payment method / reference</strong><span>${esc(p.method)} · ${esc(p.reference||'—')}</span></div><div class="clinical-print-field"><strong>Issued and approved by</strong><span>${esc(p.issued_by)} / ${esc(p.approved_by)} · Signature: ____________________</span></div><div class="clinical-print-field"><strong>Content fingerprint (SHA-256)</strong><span class="mono">${p.content_hash?esc(p.content_hash):'Server seal pending sync'}</span></div>${verificationQrHtml('payroll',p.id,p.synced===1)}</div>`;window.print();
}
function voidPayroll(id){const p=ROWS.payroll_records.get(id);if(!p||p.status!=='issued')return;confirmDialog('Void payslip?',`Void <strong>${esc(p.payroll_no)}</strong>? The QR will show that it was voided.`,async()=>{const puts=[];stageRow('payroll_records',{...p,status:'void'},puts,nowIso());await commitRows(puts);renderTabContent();toast('Payroll record voided.','success');},'Void payslip',true);}

function openExpenseVoucherModal(){
  openModal(`<h2>Expense payment voucher</h2><p class="muted">Record what was paid, the payee, and the payment reference. The issued voucher is locked; void it if it was entered in error.</p>
    <div class="form-grid cols-2"><div class="field"><label for="evDate">Expense date</label><input id="evDate" type="date" value="${todayStr()}" required></div><div class="field"><label for="evCategory">Category</label><select id="evCategory"><option>Laboratory reagents &amp; supplies</option><option>Medicines &amp; stock purchases</option><option>Rent</option><option>Utilities</option><option>Transport</option><option>Equipment &amp; maintenance</option><option>Staff welfare</option><option>Other</option></select></div><div class="field"><label for="evPayee">Paid to / payee</label><input id="evPayee" maxlength="200" required></div><div class="field"><label for="evMethod">Payment method</label><select id="evMethod"><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="bank">Bank</option><option value="other">Other</option></select></div><div class="field span-all"><label for="evReference">Payment or supporting document reference</label><input id="evReference" maxlength="100" placeholder="Receipt no., transaction ID, or file reference"></div></div>
    <h3 class="mt-4">Items paid</h3><div id="evLines"></div><div class="row-between mt-2"><button class="btn small secondary" id="evAddLine" type="button">${icon('plus')} Add item</button><strong>Total: UGX <span id="evTotal">0</span></strong></div>
    <div class="modal-actions"><button class="btn secondary" id="evCancel" type="button">Cancel</button><button class="btn" id="evIssue" type="button">Issue voucher</button></div>`,{wide:true});
  const lines=document.getElementById('evLines');
  const addLine=(description='',amount='')=>{
    if(lines.querySelectorAll('[data-ev-line]').length>=50){toast('An expense voucher can contain up to 50 items.');return;}
    const row=document.createElement('div');row.dataset.evLine='1';row.className='form-grid cols-2 mt-2';
    row.innerHTML=`<div class="field"><label>Item or reason</label><input data-ev-description maxlength="500" value="${esc(description)}" placeholder="e.g. Malaria RDT test kits"></div><div class="field"><label>Amount (UGX)</label><div class="row"><input data-ev-amount type="number" min="0.01" step="0.01" value="${esc(amount)}"><button class="btn small ghost" type="button" data-ev-remove aria-label="Remove item">Remove</button></div></div>`;
    lines.append(row);
    row.querySelector('[data-ev-remove]').onclick=()=>{row.remove();updateTotal();};
    row.querySelectorAll('input').forEach(el=>el.addEventListener('input',updateTotal));
  };
  function updateTotal(){const total=Array.from(lines.querySelectorAll('[data-ev-amount]')).reduce((n,e)=>n+(Number(e.value)||0),0);document.getElementById('evTotal').textContent=fmt(total);}
  addLine();
  document.getElementById('evAddLine').onclick=()=>addLine();
  document.getElementById('evCancel').onclick=closeModal;
  document.getElementById('evIssue').onclick=async()=>{
    const items=Array.from(lines.querySelectorAll('[data-ev-line]')).map(row=>({description:row.querySelector('[data-ev-description]').value.trim(),amount:Number(row.querySelector('[data-ev-amount]').value)}));
    if(!document.getElementById('evDate').value||!document.getElementById('evPayee').value.trim()||items.some(x=>!x.description||!(x.amount>0))){toast('Enter the date, payee, and a description and positive amount for each line.');return;}
    const id=uuid(), stamp=nowIso(), total=items.reduce((n,x)=>n+x.amount,0), date=document.getElementById('evDate').value;
    const voucherNo=`EXP-${date.replaceAll('-','')}-${id.slice(-6).toUpperCase()}`, puts=[];
    stageRow('expense_vouchers',{id,voucher_no:voucherNo,expense_date:date,category:document.getElementById('evCategory').value,payee:document.getElementById('evPayee').value.trim(),reference:document.getElementById('evReference').value.trim(),method:document.getElementById('evMethod').value,items_json:JSON.stringify(items),total,status:'issued',issued_at:stamp,issued_by:session.username,approved_by:session.username},puts,stamp);
    await commitRows(puts);closeModal();renderTabContent();toast('Expense voucher issued.','success');printExpenseVoucher(id);
  };
}

function printExpenseVoucher(id){
  const e=ROWS.expense_vouchers.get(id);if(!e)return;const items=expenseItems(e),ident=STATE.settings.identity||{},area=document.getElementById('receiptPrintArea');if(!area)return;
  area.innerHTML=`<div class="receipt clinical-report"><div class="rc-head">${ident.logo?`<img src="${ident.logo}" alt="">`:''}<div><strong>${esc(ident.name||'Health facility')}</strong><span>${esc(ident.location||'')}${ident.contact?` · ${esc(ident.contact)}`:''}</span></div></div><h2>Expense payment voucher</h2><div class="rc-meta"><span>Voucher: <strong>${esc(e.voucher_no)}</strong></span><span>Date: ${esc(e.expense_date)}</span></div>${e.status==='void'?'<p class="text-danger"><strong>VOID</strong></p>':''}<div class="clinical-print-field"><strong>Payee</strong><span>${esc(e.payee)}</span></div><div class="clinical-print-field"><strong>Category</strong><span>${esc(e.category)}</span></div><div class="clinical-print-field"><strong>Payment method / reference</strong><span>${esc(e.method)} · ${esc(e.reference||'—')}</span></div><table><thead><tr><th>Item / reason</th><th class="num">Amount (UGX)</th></tr></thead><tbody>${items.map(item=>`<tr><td>${esc(item.description)}</td><td class="num">${fmt(item.amount)}</td></tr>`).join('')}</tbody></table><div class="rc-total">Voucher total: ${fmt(e.total)}</div><div class="clinical-print-field"><strong>Issued and approved by</strong><span>${esc(e.issued_by)} / ${esc(e.approved_by)} · Signature: ____________________</span></div><div class="clinical-print-field"><strong>Content fingerprint (SHA-256)</strong><span class="mono">${e.content_hash?esc(e.content_hash):'Server seal pending sync'}</span></div>${verificationQrHtml('expense',e.id,e.synced===1)}</div>`;
  window.print();
}

function voidExpenseVoucher(id){
  const e=ROWS.expense_vouchers.get(id);if(!e||e.status!=='issued')return;
  confirmDialog('Void expense voucher?',`Void <strong>${esc(e.voucher_no)}</strong>? The record will remain saved and its QR check will show that it was voided.`,async()=>{const puts=[];stageRow('expense_vouchers',{...e,status:'void'},puts,nowIso());await commitRows(puts);renderTabContent();toast('Expense voucher voided.','success');},'Void voucher',true);
}
