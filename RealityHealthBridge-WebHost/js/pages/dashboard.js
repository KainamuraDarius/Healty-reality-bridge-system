// Dashboard page.

function greeting(){
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// Today band at the top of the home page (admins and staff).
function dashHero(firstName, figureLabel, figure, figureSub){
  const name = STATE.settings.identity ? STATE.settings.identity.name : 'your facility';
  const day = new Date().toLocaleDateString('en-GB',{ weekday:'long', day:'numeric', month:'short', year:'numeric' });
  return `
  <section class="dash-hero">
    <div class="dash-hero-copy">
      <span class="dash-date">${esc(day)}</span>
      <h2>${greeting()}, ${esc(firstName)}</h2>
      <p>Here's ${esc(name)} today.</p>
      <div class="dash-hero-actions">
        <button class="btn cta" type="button" data-goto="sell">${icon('plus')} ${isClinic() ? 'New patient bill' : 'New sale'}</button>
        <button class="btn dash-glass" type="button" data-goto="stockin">${icon('truck')} Stock in</button>
      </div>
    </div>
    <div class="dash-hero-figure">
      <span>${figureLabel}</span>
      <strong>${figure}</strong>
      <em>${figureSub}</em>
    </div>
  </section>`;
}
// "Needs attention" as a short action list: out of stock, low stock, expiring.
function attentionListHtml(low, out, exp){
  const n = low.length + out.length + exp.length;
  if(n === 0) return emptyState('All good', 'No low stock or expiring items.', 'checkCircle', true);
  const item = (tone, ic, name, sub, tag, goto)=> `<button class="att-item" type="button" data-goto="${goto}"><span class="att-ic ${tone}">${icon(ic)}</span><span class="att-txt"><strong>${name}</strong><small>${sub}</small></span><span class="tag ${tone==='danger'?'out':'low'}">${tag}</span></button>`;
  const rows = [
    ...out.map(d=> item('danger', 'xCircle', esc(d.name), 'Restock to sell again', 'Out', 'inventory')),
    ...low.map(d=> item('warning', 'alert', esc(d.name), `Reorder level ${d.reorderLevel||0}`, `${totalStockQty(d.id)} left`, 'inventory')),
    ...exp.slice(0,6).map(b=>{ const d = drugById(b.drugId), days = daysToExpiry(b.expiry);
      return item(days<=0 ? 'danger' : 'warning', 'hourglass', d ? esc(d.name) : '—', `Batch <span class="mono">${esc(b.batchNo)||'—'}</span> · ${b.qtyRemaining} left`, days<=0 ? 'Expired' : `${days}d`, 'expiry'); })
  ];
  return `<div class="att-list">${rows.join('')}</div>`;
}

// Admins: "your verification is being checked" while RHS reviews the registration.
function kycPendingNoteHtml(){
  if(!isOwner() || kycState().state !== 'submitted') return '';
  return alertBox(`<span class="alert-title">Verification in progress</span>REALITY HEALTH SYSTEM is checking your registration documents. You can keep working meanwhile. <a data-goto-kyc role="button" tabindex="0">View or update →</a>`, 'info', 'clock');
}

function viewDashboard(){
  if(isClinic()) return isOwner() ? viewClinicDashboard() : viewClinicStaffHome();
  if(!isOwner()) return viewStaffHome();
  const low = lowStockDrugs(), out = outOfStockDrugs(), exp = expiringBatches(30);
  const today = todaysSales();
  const acc = findAccount(session.username) || {};
  const firstName = (acc.fullName || session.username).split(' ')[0];
  const attention = low.length + out.length + exp.length;
  const isEmpty = STATE.drugs.length === 0;
  const money = can('finance'); // profit, cost and stock value: super admin, or ticked "Finance"

  return `
  ${dashHero(firstName, "Today's sales", fmt(todaysRevenue()), `${today.length} sale${today.length===1?'':'s'}${money ? ` · ${fmt(todaysProfit())} profit` : ''}`)}
  ${kycPendingNoteHtml()}

  ${isSuperAdmin() && staffAccounts().length===0 && partnerAdmins().length===0 ? alertBox(`<span class="alert-title">Add your team</span>Create a login for each person who dispenses or sells (up to ${MAX_STAFF_ACCOUNTS} staff), and up to ${MAX_PARTNER_ADMINS()} more admins, such as a co-owner or manager. You choose what each admin may see. Every sale then shows who made it. <a data-goto="team" role="button" tabindex="0">Go to Team →</a>`, 'info', 'users') : ''}

  ${isEmpty ? `
  <div class="panel onboarding">
    ${emptyState('Your stock book is empty', 'Start by recording your first delivery under <strong>Stock In</strong>. Once stock is in, you can sell, print receipts and track expiry.', 'package')}
    <div class="row" style="justify-content:center;"><button class="btn cta" type="button" data-goto="stockin">${icon('plus')} Record first stock</button></div>
  </div>` : ''}

  <div class="stats">
    ${money ? statCard("Today's profit", fmt(todaysProfit()), 'trendingUp', 'success', today.length ? `${Math.round(todaysProfit() / Math.max(1, todaysRevenue()) * 100)}% of today's sales` : 'no sales yet') : ''}
    ${money ? statCard('Stock value (cost)', fmt(stockValue()), 'package', 'violet', `${fmt(potentialSalesValue())} at selling price`) : ''}
    ${statCard('Low / out of stock', `${low.length} / ${out.length}`, 'alert', (low.length+out.length)>0 ? 'danger' : 'success', 'products needing restock', (low.length+out.length)>0 ? 'warn' : '')}
    ${statCard('Expiring in 30 days', exp.length, 'hourglass', exp.length>0 ? 'warning' : 'success', 'batches with stock left', exp.length>0 ? 'amber' : '')}
  </div>

  <div class="two-col">
    <div class="panel">
      <div class="card-header"><h2>${icon('receipt')} Today's transactions</h2><span class="hint">${today.length} sale(s)</span></div>
      ${today.length===0 ? emptyState('No sales yet today', 'Sales you record under <a data-goto="sell" role="button" tabindex="0">Sell / Dispense</a> will appear here.', 'receipt', true) :
        `${salesSearchBar('dashSalesTable')}<div class="table-wrap"><table id="dashSalesTable"><thead><tr><th>Time</th><th>Customer</th><th>Items</th><th>Diagnosis</th><th class="num">Total</th></tr></thead><tbody>
        ${today.slice().reverse().map(s=>`
          <tr>
            <td class="nowrap mono">${fmtTime(s.date)}</td>
            <td><span class="cell-strong">${esc(s.buyer)||'Walk-in'}</span><span class="cell-sub mono">${s.patientNo ? esc(s.patientNo) : ''}${s.buyerContact ? ' · ' + esc(s.buyerContact) : ''}</span></td>
            <td>${saleItemsText(s)}</td>
            <td>${esc(s.diagnosis)||'—'}</td>
            <td class="num">${fmt(s.total)}</td>
          </tr>`).join('')}
        </tbody></table></div>${salesNoMatch('dashSalesTable')}`}
    </div>
    <div class="panel">
      <div class="card-header"><h2>${icon('alert')} Needs attention</h2>${attention ? `<span class="hint">${attention}</span>` : ''}</div>
      ${attentionListHtml(low, out, exp)}
    </div>
  </div>

  <div class="panel">
    <div class="card-header"><h2>${icon('barChart')} All-time summary</h2><span class="hint">since the first record</span></div>
    <dl class="ledger-row">
      <div><dt>Sales revenue</dt><dd>${fmt(STATE.sales.reduce((a,s)=>a+s.total,0))}</dd><small>${STATE.sales.length} sales</small></div>
      ${money ? `<div><dt>Profit (margin)</dt><dd class="good">${fmt(allTimeProfit())}</dd><small>from batch cost prices</small></div>` : ''}
      <div><dt>Stock received</dt><dd>${STATE.batches.reduce((a,b)=>a+b.qtyReceived,0).toLocaleString()} <span>units</span></dd><small>${STATE.batches.length} batches</small></div>
      <div><dt>Units sold</dt><dd>${STATE.sales.reduce((a,s)=>a+s.items.reduce((x,i)=>x+i.qty,0),0).toLocaleString()} <span>units</span></dd><small>dispensed to patients</small></div>
    </dl>
  </div>
  `;
}

function wireDashboard(){
  // quick actions use data-goto (handled in shell.js); "unpaid balances" opens the Sales Log filtered
  document.querySelectorAll('[data-goto-owed]').forEach(b=> b.onclick = ()=>{ salesLogFilter = 'balance'; goTab('sales'); });
}

// ---------- Clinics: patients, billing and diagnoses ----------
const saleBalance = s => Math.max(0, num(s.total) - num(s.amountPaid));
function unpaidSales(){ return STATE.sales.filter(s=> saleBalance(s) > 0).sort((a,b)=> saleBalance(b) - saleBalance(a)); }
// Money received today (new sales and balances paid on older ones).
function collectedToday(){
  const t = todayStr();
  return STATE.sales.reduce((a,s)=> a + (s.paymentHistory || []).filter(p=> String(p.date).slice(0,10) === t).reduce((x,p)=> x + p.amount, 0), 0);
}
// Most common diagnoses in the last `days` days ("Malaria, UTI" counts both).
function topDiagnoses(days = 30, n = 6){
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const m = new Map();
  STATE.sales.forEach(s=>{
    if(!s.diagnosis || s.date < since) return;
    s.diagnosis.split(/[,;\/+]|\band\b/i).forEach(x=>{
      const label = x.trim().replace(/\.$/, ''); if(label.length < 2) return;
      const key = label.toLowerCase();
      const e = m.get(key) || { label: label.charAt(0).toUpperCase() + label.slice(1), n:0 };
      e.n++; m.set(key, e);
    });
  });
  return Array.from(m.values()).sort((a,b)=> b.n - a.n).slice(0, n);
}
function diagnosesPanelHtml(){
  const top = topDiagnoses();
  const max = top.length ? top[0].n : 1;
  return `<div class="panel">
    <div class="card-header"><h2>${icon('stethoscope')} Top diagnoses</h2><span class="hint">last 30 days</span></div>
    ${top.length === 0 ? emptyState('No diagnoses yet', 'Add the diagnosis when billing a patient to see the most common conditions here.', 'stethoscope', true) : `
    <ul class="diag-list">${top.map(d=>`<li><span class="diag-name">${esc(d.label)}</span><span class="diag-bar"><i style="width:${Math.max(6, Math.round(d.n / max * 100))}%"></i></span><span class="diag-n">${d.n}</span></li>`).join('')}</ul>`}
  </div>`;
}
function patientsTodayTableHtml(today, withBalance){
  if(today.length === 0) return emptyState('No patients yet today', 'Patients you bill under <a data-goto="sell" role="button" tabindex="0">Dispense &amp; Bill</a> appear here.', 'users', true);
  return `${salesSearchBar('dashSalesTable')}<div class="table-wrap"><table id="dashSalesTable"><thead><tr><th>Time</th><th>Patient</th><th>Diagnosis</th>${withBalance ? '<th class="num">Bill</th><th class="num">Balance</th>' : '<th>Items</th><th>Served by</th>'}</tr></thead><tbody>
    ${today.slice().reverse().map(s=>{ const bal = saleBalance(s); return `
      <tr>
        <td class="nowrap mono">${fmtTime(s.date)}</td>
        <td><span class="cell-strong">${esc(s.buyer) || 'Patient'}</span><span class="cell-sub mono">${s.patientNo ? esc(s.patientNo) : ''}${s.buyerContact ? ' · ' + esc(s.buyerContact) : ''}</span></td>
        <td>${esc(s.diagnosis) || '—'}</td>
        ${withBalance ? `<td class="num nowrap">${fmt(s.total)}</td><td class="num nowrap">${bal > 0 ? `<span class="balance-tag">${fmt(bal)}</span>` : '<span class="paid-tag">Paid</span>'}</td>`
          : `<td>${saleItemsText(s)}</td><td>${esc(s.soldBy) || '—'}</td>`}
      </tr>`; }).join('')}
  </tbody></table></div>${salesNoMatch('dashSalesTable')}`;
}

function viewClinicDashboard(){
  const low = lowStockDrugs(), out = outOfStockDrugs(), exp = expiringBatches(30);
  const today = todaysSales();
  const acc = findAccount(session.username) || {};
  const firstName = (acc.fullName || session.username).split(' ')[0];
  const attention = low.length + out.length + exp.length;
  const owing = unpaidSales(), owed = owing.reduce((a,s)=> a + saleBalance(s), 0);
  const money = can('finance');
  const isEmpty = STATE.drugs.length === 0;
  return `
  ${dashHero(firstName, 'Patients today', String(today.length), `${fmt(todaysRevenue())} billed · ${fmt(collectedToday())} collected`)}
  ${kycPendingNoteHtml()}

  ${isSuperAdmin() && staffAccounts().length===0 && partnerAdmins().length===0 ? alertBox(`<span class="alert-title">Add your team</span>Create a login for each nurse, clinician or dispenser (up to ${MAX_STAFF_ACCOUNTS} staff), and up to ${MAX_PARTNER_ADMINS()} more admins. Every bill then shows who made it. <a data-goto="team" role="button" tabindex="0">Go to Team →</a>`, 'info', 'users') : ''}

  ${isEmpty ? `
  <div class="panel onboarding">
    ${emptyState('Add your medicines and supplies first', 'Record what you have in stock under <strong>Stock In</strong>. You can then bill patients for the drugs you give, print receipts and track expiry.', 'package')}
    <div class="row" style="justify-content:center;"><button class="btn cta" type="button" data-goto="stockin">${icon('plus')} Record first stock</button></div>
  </div>` : ''}

  <div class="stats">
    ${statCard('Billed today', fmt(todaysRevenue()), 'receipt', 'violet', `${fmt(collectedToday())} collected today`)}
    ${statCard('Unpaid balances', fmt(owed), 'wallet', owed > 0 ? 'warning' : 'success', owing.length ? `${owing.length} patient bill${owing.length===1?'':'s'} not fully paid` : 'everyone has paid', owed > 0 ? 'amber' : '')}
    ${money ? statCard("Today's profit on drugs", fmt(todaysProfit()), 'trendingUp', 'success', 'from batch cost prices') : statCard('Low / out of stock', `${low.length} / ${out.length}`, 'alert', (low.length+out.length)>0 ? 'danger' : 'success', 'products needing restock', (low.length+out.length)>0 ? 'warn' : '')}
    ${statCard('Expiring in 30 days', exp.length, 'hourglass', exp.length>0 ? 'warning' : 'success', 'batches with stock left', exp.length>0 ? 'amber' : '')}
  </div>

  <div class="two-col">
    <div class="panel">
      <div class="card-header"><h2>${icon('users')} Today's patients</h2><span class="hint">${today.length} visit${today.length===1?'':'s'}</span></div>
      ${patientsTodayTableHtml(today, true)}
    </div>
    <div class="panel">
      <div class="card-header"><h2>${icon('alert')} Needs attention</h2>${attention ? `<span class="hint">${attention}</span>` : ''}</div>
      ${attentionListHtml(low, out, exp)}
    </div>
  </div>

  <div class="two-col">
    ${diagnosesPanelHtml()}
    <div class="panel">
      <div class="card-header"><h2>${icon('wallet')} Unpaid balances</h2>${owing.length ? `<button class="btn small secondary" type="button" data-goto-owed>See all ${owing.length}</button>` : ''}</div>
      ${owing.length === 0 ? emptyState('Nothing owed', 'Bills with a balance appear here until they are paid.', 'checkCircle', true) : `
      <div class="att-list">${owing.slice(0, 6).map(s=>`
        <button class="att-item" type="button" data-goto-owed><span class="att-ic warning">${icon('user')}</span>
          <span class="att-txt"><strong>${esc(s.buyer) || 'Patient'}</strong><small>${s.patientNo ? `<span class="mono">${esc(s.patientNo)}</span> · ` : ''}${esc(fmtDate(s.date))}</small></span>
          <span class="tag out">${fmt(saleBalance(s))}</span></button>`).join('')}</div>`}
    </div>
  </div>

  <div class="panel">
    <div class="card-header"><h2>${icon('barChart')} All-time summary</h2><span class="hint">since the first record</span></div>
    <dl class="ledger-row">
      <div><dt>Patient visits</dt><dd>${STATE.sales.length.toLocaleString()}</dd><small>bills recorded</small></div>
      <div><dt>Total billed</dt><dd>${fmt(STATE.sales.reduce((a,s)=>a+s.total,0))}</dd><small>${fmt(owed)} still owed</small></div>
      ${money ? `<div><dt>Profit on drugs</dt><dd class="good">${fmt(allTimeProfit())}</dd><small>from batch cost prices</small></div>` : ''}
      <div><dt>Units dispensed</dt><dd>${STATE.sales.reduce((a,s)=>a+s.items.reduce((x,i)=>x+i.qty,0),0).toLocaleString()} <span>units</span></dd><small>${STATE.batches.length} batches received</small></div>
    </dl>
  </div>
  `;
}

// Clinic staff: today's patients and stock, no money totals beyond the bills they see.
function viewClinicStaffHome(){
  const low = lowStockDrugs(), out = outOfStockDrugs(), exp = expiringBatches(30);
  const today = todaysSales();
  const mine = today.filter(s=>s.soldBy===session.username);
  const acc = findAccount(session.username) || {};
  const firstName = (acc.fullName || session.username).split(' ')[0];
  const attention = low.length + out.length + exp.length;
  return `
  ${dashHero(firstName, 'Patients I served today', String(mine.length), `${today.length} patient${today.length===1?'':'s'} seen by everyone today`)}

  <div class="stats">
    ${statCard('Patients today', today.length, 'users', 'violet', 'all staff')}
    ${statCard('Low / out of stock', `${low.length} / ${out.length}`, 'alert', (low.length+out.length)>0 ? 'danger' : 'success', 'tell your admin to restock', (low.length+out.length)>0 ? 'warn' : '')}
    ${statCard('Expiring in 30 days', exp.length, 'hourglass', exp.length>0 ? 'warning' : 'success', 'use these first', exp.length>0 ? 'amber' : '')}
  </div>

  <div class="two-col">
    <div class="panel">
      <div class="card-header"><h2>${icon('users')} Today's patients</h2><span class="hint">${today.length}</span></div>
      ${patientsTodayTableHtml(today, false)}
    </div>
    <div class="panel">
      <div class="card-header"><h2>${icon('alert')} Needs attention</h2>${attention ? `<span class="hint">${attention}</span>` : ''}</div>
      ${attentionListHtml(low, out, exp)}
    </div>
  </div>
  ${diagnosesPanelHtml()}
  `;
}

// Staff home: the day's work at a glance — no profit, stock value or other finance figures.
function viewStaffHome(){
  const low = lowStockDrugs(), out = outOfStockDrugs(), exp = expiringBatches(30);
  const today = todaysSales();
  const mine = today.filter(s=>s.soldBy===session.username);
  const unitsToday = today.reduce((a,s)=>a+s.items.reduce((x,i)=>x+i.qty,0),0);
  const acc = findAccount(session.username) || {};
  const firstName = (acc.fullName || session.username).split(' ')[0];
  const attention = low.length + out.length + exp.length;
  return `
  ${dashHero(firstName, 'My sales today', String(mine.length), `${today.length} sale${today.length===1?'':'s'} by everyone today`)}

  <div class="stats">
    ${statCard('Items sold today', unitsToday.toLocaleString(), 'cart', 'violet', 'units dispensed')}
    ${statCard('Low / out of stock', `${low.length} / ${out.length}`, 'alert', (low.length+out.length)>0 ? 'danger' : 'success', 'tell your admin to restock', (low.length+out.length)>0 ? 'warn' : '')}
    ${statCard('Expiring in 30 days', exp.length, 'hourglass', exp.length>0 ? 'warning' : 'success', 'sell these first', exp.length>0 ? 'amber' : '')}
  </div>

  <div class="two-col">
    <div class="panel">
      <div class="card-header"><h2>${icon('receipt')} Today's sales</h2><span class="hint">${today.length}</span></div>
      ${today.length===0 ? emptyState('No sales yet today', 'Sales recorded under <a data-goto="sell" role="button" tabindex="0">Sell / Dispense</a> appear here.', 'receipt', true) :
        `${salesSearchBar('dashSalesTable')}<div class="table-wrap"><table id="dashSalesTable"><thead><tr><th>Time</th><th>Customer</th><th>Items</th><th>Sold by</th><th class="num">Total</th></tr></thead><tbody>
        ${today.slice().reverse().map(s=>`
          <tr>
            <td class="nowrap mono">${fmtTime(s.date)}</td>
            <td><span class="cell-strong">${esc(s.buyer)||'Walk-in'}</span><span class="cell-sub mono">${esc(s.patientNo)||''}</span></td>
            <td>${saleItemsText(s)}</td>
            <td>${esc(s.soldBy)||'—'}</td>
            <td class="num">${fmt(s.total)}</td>
          </tr>`).join('')}
        </tbody></table></div>${salesNoMatch('dashSalesTable')}`}
    </div>
    <div class="panel">
      <div class="card-header"><h2>${icon('alert')} Needs attention</h2>${attention ? `<span class="hint">${attention}</span>` : ''}</div>
      ${attentionListHtml(low, out, exp)}
    </div>
  </div>
  `;
}
