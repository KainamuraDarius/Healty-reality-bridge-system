<?php
// Public document check for QR codes on issued sales and payment receipts.
// The QR contains only a row ID; patient names, contacts and diagnoses are never returned.
require_once __DIR__ . '/lib.php';

$body = start_request();
$type = (string)($body['type'] ?? '');
$id = $body['id'] ?? '';
if (!in_array($type, ['sale', 'payment', 'lab', 'lab-result', 'clinical', 'expense', 'payroll', 'wholesale', 'vet'], true) || !valid_id($id, 36)) {
    fail(400, 'bad_reference', 'This document reference is not valid.');
}

$pdo = db();
$doc = null;
if ($type === 'clinical') {
    $s = $pdo->prepare(
        'SELECT d.id, d.doc_type, d.doc_no, d.status, d.issued_at, d.payload_json, d.content_hash,
                f.name AS facility_name,
                (SELECT newer.doc_no FROM clinical_documents newer WHERE newer.previous_document_id = d.id AND newer.facility_id = d.facility_id AND newer.status IN (\'issued\', \'amended\', \'void\') AND newer.deleted = 0 ORDER BY newer.created_at DESC LIMIT 1) AS current_reference
           FROM clinical_documents d JOIN facilities f ON f.id = d.facility_id AND f.deleted = 0
          WHERE d.id = ? AND d.deleted = 0 LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $hashOk = $r['content_hash'] !== '' && hash_equals((string)$r['content_hash'], clinical_document_hash((string)$r['doc_type'], (string)$r['doc_no'], (string)$r['payload_json']));
        $status = $r['status'] === 'issued' ? 'valid' : ($r['status'] === 'amended' ? 'amended' : ($r['status'] === 'void' ? 'void' : 'not_issued'));
        $labels = ['consultation' => 'Consultation record', 'prescription' => 'Prescription', 'drug_chart' => 'Drug chart prescription', 'inpatient_drug_chart' => 'Inpatient medication chart', 'referral' => 'Referral form', 'discharge' => 'Discharge summary', 'lab_request' => 'Laboratory request', 'bill' => 'Clinical invoice', 'payment_receipt' => 'Clinical payment receipt'];
        $payload = json_decode((string)$r['payload_json'], true);
        $fields = is_array($payload['fields'] ?? null) ? $payload['fields'] : [];
        $doc = ['verified' => $hashOk && $status !== 'not_issued', 'integrity_error' => !$hashOk && $status !== 'not_issued', 'type' => $labels[$r['doc_type']] ?? 'Clinical document',
            'facility' => $r['facility_name'], 'reference' => $r['doc_no'] ?: ('RHB-' . strtoupper(substr($r['id'], -8))),
            'issued_at' => $r['issued_at'] ? to_iso($r['issued_at']) : null, 'status' => $status,
            'current_reference' => $r['current_reference'] ?: null,
            'fingerprint' => $hashOk ? strtoupper(substr($r['content_hash'], 0, 16)) : 'INVALID'];
        if ($r['doc_type'] === 'bill') {
            $doc['invoice_total'] = 'UGX ' . number_format((float)($fields['total'] ?? 0), 0);
            $doc['paid_at_issue'] = 'UGX ' . number_format((float)($fields['initial_payment'] ?? 0), 0);
            $doc['balance_at_issue'] = 'UGX ' . number_format((float)($fields['balance'] ?? 0), 0);
        } elseif ($r['doc_type'] === 'payment_receipt') {
            $doc['clinical_payment'] = 'UGX ' . number_format((float)($fields['payment'] ?? 0), 0);
            $doc['bill_reference'] = (string)($fields['bill_no'] ?? '');
            $doc['remaining_balance'] = 'UGX ' . number_format((float)($fields['balance'] ?? 0), 0);
        }
    }
} elseif ($type === 'lab-result') {
    $s = $pdo->prepare(
        'SELECT i.id, i.facility_id, i.order_id, i.test_code, i.test_name, i.specimen_type, i.collected_at, i.template_json, i.result_data, i.result_text, i.interpretation, i.previous_result_id,
                i.technologist, i.verified_by, i.verified_at, i.result_hash, i.result_status, i.released_at,
                i.deleted AS item_deleted, o.deleted AS order_deleted,
                f.name AS facility_name
           FROM lab_order_items i JOIN lab_orders o ON o.id = i.order_id
           JOIN facilities f ON f.id = i.facility_id AND f.deleted = 0
          WHERE i.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $released = in_array($r['result_status'], ['released', 'amended'], true) && !(int)$r['item_deleted'] && !(int)$r['order_deleted'];
        $hashOk = $r['result_hash'] !== '' && hash_equals((string)$r['result_hash'], lab_result_hash($r));
        $status = $r['result_status'] === 'amended' ? 'amended' : ($released ? 'valid' : 'not_released');
        $next = null;
        if ($status === 'amended') {
            $n = $pdo->prepare('SELECT id FROM lab_order_items WHERE previous_result_id = ? AND facility_id = ? AND deleted = 0 ORDER BY created_at DESC LIMIT 1');
            $n->execute([$id, $r['facility_id'] ?? '']);
            $next = $n->fetchColumn() ?: null;
        }
        $doc = ['verified' => $released && $hashOk, 'integrity_error' => $released && !$hashOk, 'type' => 'Laboratory result report', 'facility' => $r['facility_name'],
            'reference' => 'RHB-' . strtoupper(substr($r['id'], -8)), 'issued_at' => $r['released_at'] ? to_iso($r['released_at']) : null,
            'status' => $status, 'current_reference' => $next ? 'RHB-' . strtoupper(substr($next, -8)) : null,
            'fingerprint' => $hashOk ? strtoupper(substr($r['result_hash'], 0, 16)) : 'INVALID'];
    }
} elseif ($type === 'lab') {
    $s = $pdo->prepare(
        'SELECT o.id, o.created_at, o.total, o.deleted AS order_deleted, f.name AS facility_name,
                (SELECT COALESCE(SUM(p.amount), 0) FROM lab_order_payments p WHERE p.order_id = o.id AND p.deleted = 0) AS paid
           FROM lab_orders o JOIN facilities f ON f.id = o.facility_id AND f.deleted = 0
          WHERE o.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $total = (float)$r['total']; $paid = (float)$r['paid'];
        $doc = ['verified' => true, 'type' => 'Laboratory bill', 'facility' => $r['facility_name'],
            'reference' => 'RHB-' . strtoupper(substr($r['id'], -8)), 'issued_at' => to_iso($r['created_at']),
            'status' => (int)$r['order_deleted'] ? 'void' : 'valid', 'total' => 'UGX ' . number_format($total, 0),
            'paid' => 'UGX ' . number_format($paid, 0), 'balance' => 'UGX ' . number_format(max(0, $total - $paid), 0)];
    }
} elseif ($type === 'expense') {
    $s = $pdo->prepare(
        'SELECT e.id, e.voucher_no, e.expense_date, e.category, e.payee, e.reference, e.method, e.items_json, e.total, e.status, e.issued_at, e.issued_by, e.approved_by, e.content_hash, e.deleted,
                f.name AS facility_name
           FROM expense_vouchers e JOIN facilities f ON f.id = e.facility_id AND f.deleted = 0
          WHERE e.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $hashOk = $r['content_hash'] !== '' && hash_equals((string)$r['content_hash'], expense_voucher_hash($r));
        $voided = $r['status'] === 'void' || (int)$r['deleted'] === 1;
        $doc = ['verified' => $hashOk, 'integrity_error' => !$hashOk, 'type' => 'Expense voucher', 'facility' => $r['facility_name'],
            'reference' => $r['voucher_no'], 'issued_at' => to_iso($r['issued_at']), 'status' => $voided ? 'void' : 'valid',
            'fingerprint' => $hashOk ? strtoupper(substr($r['content_hash'], 0, 16)) : 'INVALID',
            'expense_total' => 'UGX ' . number_format((float)$r['total'], 0), 'expense_category' => $r['category']];
    }
} elseif ($type === 'payroll') {
    $s = $pdo->prepare(
        'SELECT p.id, p.payroll_no, p.pay_period, p.status, p.issued_at, p.content_hash, p.deleted,
                p.employee_no, p.employee_name, p.days_worked, p.earnings_json, p.deductions_json,
                p.gross_pay, p.total_deductions, p.net_pay, p.method, p.reference, p.issued_by, p.approved_by,
                f.name AS facility_name
           FROM payroll_records p JOIN facilities f ON f.id = p.facility_id AND f.deleted = 0
          WHERE p.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $hashOk = $r['content_hash'] !== '' && hash_equals((string)$r['content_hash'], payroll_record_hash($r));
        $voided = $r['status'] === 'void' || (int)$r['deleted'] === 1;
        // Public QR verification must not expose employee identity, salary, or payment details.
        $doc = ['verified' => $hashOk, 'integrity_error' => !$hashOk, 'type' => 'Payroll document', 'facility' => $r['facility_name'],
            'reference' => $r['payroll_no'], 'issued_at' => to_iso($r['issued_at']), 'status' => $voided ? 'void' : 'valid',
            'fingerprint' => $hashOk ? strtoupper(substr($r['content_hash'], 0, 16)) : 'INVALID'];
    }
} elseif ($type === 'wholesale') {
    $s=$pdo->prepare('SELECT w.id,w.order_no,w.order_date,w.status,w.total,w.content_hash,w.deleted,f.name AS facility_name FROM wholesale_orders w JOIN facilities f ON f.id=w.facility_id AND f.deleted=0 WHERE w.id=? LIMIT 1');
    $s->execute([$id]);
    if($r=$s->fetch()){
        $s2=$pdo->prepare('SELECT * FROM wholesale_orders WHERE id=? LIMIT 1');$s2->execute([$id]);$hashRow=$s2->fetch();
        $hashOk=$r['content_hash']!==''&&hash_equals((string)$r['content_hash'],wholesale_order_hash($hashRow));$voided=$r['status']==='cancelled'||(int)$r['deleted']===1;
        $doc=['verified'=>$hashOk,'integrity_error'=>!$hashOk,'type'=>'Wholesale order invoice','facility'=>$r['facility_name'],'reference'=>$r['order_no'],'issued_at'=>to_iso($r['order_date'].' 00:00:00.000'),'status'=>$voided?'void':'valid','fingerprint'=>$hashOk?strtoupper(substr($r['content_hash'],0,16)):'INVALID','wholesale_total'=>'UGX '.number_format((float)$r['total'],0)];
    }
} elseif ($type === 'vet') {
    $s=$pdo->prepare('SELECT v.*,f.name AS facility_name FROM vet_visits v JOIN facilities f ON f.id=v.facility_id AND f.deleted=0 WHERE v.id=? AND v.deleted=0 LIMIT 1');$s->execute([$id]);
    if($r=$s->fetch()){$hashOk=$r['content_hash']!==''&&hash_equals((string)$r['content_hash'],vet_visit_hash($r));$voided=$r['status']==='void';$doc=['verified'=>$hashOk&&$r['status']==='closed','integrity_error'=>$r['status']==='closed'&&!$hashOk,'type'=>'Veterinary visit record','facility'=>$r['facility_name'],'reference'=>$r['visit_no'],'issued_at'=>to_iso($r['closed_at']),'status'=>$voided?'void':($r['status']==='closed'?'valid':'not_issued'),'fingerprint'=>$hashOk?strtoupper(substr($r['content_hash'],0,16)):'INVALID'];}
} elseif ($type === 'sale') {
    $s = $pdo->prepare(
        'SELECT s.id, s.sale_date, s.total, s.deleted AS sale_deleted, f.name AS facility_name,
                (SELECT COALESCE(SUM(p.amount), 0) FROM sale_payments p WHERE p.sale_id = s.id AND p.deleted = 0) AS paid
           FROM sales s JOIN facilities f ON f.id = s.facility_id AND f.deleted = 0
          WHERE s.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $total = (float)$r['total']; $paid = (float)$r['paid'];
        $doc = ['verified' => true, 'type' => 'Sales receipt', 'facility' => $r['facility_name'],
            'reference' => 'RHB-' . strtoupper(substr($r['id'], -8)), 'issued_at' => to_iso($r['sale_date']),
            'status' => (int)$r['sale_deleted'] ? 'void' : 'valid', 'total' => 'UGX ' . number_format($total, 0),
            'paid' => 'UGX ' . number_format($paid, 0), 'balance' => 'UGX ' . number_format(max(0, $total - $paid), 0)];
    }
} else {
    $s = $pdo->prepare(
        'SELECT p.id, p.amount, p.paid_at, p.deleted AS payment_deleted, s.id AS sale_id,
                s.total, s.deleted AS sale_deleted, f.name AS facility_name,
                (SELECT COALESCE(SUM(p2.amount), 0) FROM sale_payments p2 WHERE p2.sale_id = s.id AND p2.deleted = 0) AS paid
           FROM sale_payments p JOIN sales s ON s.id = p.sale_id
           JOIN facilities f ON f.id = p.facility_id AND f.deleted = 0
          WHERE p.id = ? LIMIT 1');
    $s->execute([$id]);
    if ($r = $s->fetch()) {
        $total = (float)$r['total']; $paid = (float)$r['paid'];
        $doc = ['verified' => true, 'type' => 'Balance payment receipt', 'facility' => $r['facility_name'],
            'reference' => 'RHB-' . strtoupper(substr($r['id'], -8)), 'issued_at' => to_iso($r['paid_at']),
            'status' => ((int)$r['payment_deleted'] || (int)$r['sale_deleted']) ? 'void' : 'valid',
            'payment' => 'UGX ' . number_format((float)$r['amount'], 0), 'payment_date' => to_iso($r['paid_at']),
            'total' => 'UGX ' . number_format($total, 0), 'paid' => 'UGX ' . number_format($paid, 0),
            'balance' => 'UGX ' . number_format(max(0, $total - $paid), 0)];
    }
}

send_json(200, ['ok' => true, 'document' => $doc ?: ['verified' => false]]);
