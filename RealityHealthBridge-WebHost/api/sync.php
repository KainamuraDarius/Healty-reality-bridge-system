<?php
// POST /api/sync.php   (needs the token: header "Authorization: Bearer <token>")
//
// One call does both directions:
//  1) PUSH - "changes" holds this device's records that are waiting to upload (synced = 0).
//     Each one is saved by id: new id -> inserted; known id -> updated only if the incoming
//     updated_at is newer. Sending the same record twice never makes a duplicate.
//     "saved" lists every id the device may now mark synced = 1 (this includes records the
//     server already had a newer copy of - the newer copy comes back in "changes").
//     "rejected" lists records that can never be saved (bad data / another pharmacy), with why.
//  2) PULL - "since" is the highest server_seq this device has. The reply has every row of
//     this pharmacy with a higher server_seq (from all devices), at most 500 per call.
//     Store "server_seq" from the reply and send it as "since" next time. If "more" is true,
//     call again straight away.
//
// Request:  { since: 0, changes: { products: [ {...}, ... ], sales: [...], ... } }
//           users rows may include "login_key" when the password was set or changed.
// Response: { ok, saved: {table: [ids]}, rejected: {table: [{id, reason}]},
//             changes: {table: [rows]}, server_seq, more, server_time }
require_once __DIR__ . '/lib.php';

$body = start_request();
$auth = require_auth();
$facilityId = $auth['facility_id'];
$tokenDevice = $auth['device_id'];
$payrollActorStmt = db()->prepare('SELECT role, is_primary, permissions FROM users WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
$payrollActorStmt->execute([$auth['user_id'], $facilityId]);
$payrollActor = $payrollActorStmt->fetch() ?: null;
$canPullPayroll = $payrollActor && $payrollActor['role'] === 'owner' && ((int)$payrollActor['is_primary'] === 1 || in_array('finance', explode(',', (string)$payrollActor['permissions']), true));
// WHO made a change to people, the profile, the stamp or certificates. A phone is often shared,
// so the device's own login says nothing about who used it: each such row carries act_by (user id)
// + act_key (made from that person's password like the login key), checked here against the
// stored password_hash. A users row may instead prove itself with its own login_key.
$actorCache = [];
$pendingKeys = []; // user id => new login keys sent in this same request (password just changed)
function find_actor(string $facilityId, $userId, $key): ?array {
    global $actorCache, $pendingKeys;
    if (!is_string($userId) || !valid_login_key($key)) return null;
    $k = $userId . '|' . $key;
    if (array_key_exists($k, $actorCache)) return $actorCache[$k];
    $s = db()->prepare('SELECT * FROM users WHERE id = ? AND facility_id = ? AND deleted = 0');
    $s->execute([$userId, $facilityId]);
    $u = $s->fetch() ?: null;
    $okKey = $u && (($u['password_hash'] && password_verify($key, $u['password_hash'])) || in_array($key, $pendingKeys[$userId] ?? [], true));
    return $actorCache[$k] = $okKey ? $u : null;
}
function actor_of_row(string $facilityId, string $table, array $row): ?array {
    $a = find_actor($facilityId, $row['act_by'] ?? null, $row['act_key'] ?? null);
    if (!$a && $table === 'users') $a = find_actor($facilityId, $row['id'] ?? null, $row['login_key'] ?? null);
    return $a;
}
// A person who changes their own password and then, offline, something else: the later rows carry
// the NEW key. Accept it when this request also holds their (verified) password change.
foreach (($body['changes']['users'] ?? []) as $r) {
    if (!is_array($r) || !valid_login_key($r['login_key'] ?? null) || !is_string($r['id'] ?? null)) continue;
    $a = find_actor($facilityId, $r['act_by'] ?? null, $r['act_key'] ?? null);
    if ($a && ($a['id'] === $r['id'] || (int)$a['is_primary'] === 1)) $pendingKeys[$r['id']][] = $r['login_key'];
}
$tables = sync_tables();

// How this device is doing (shown on the RHS admin site's Support page). Never blocks the sync.
$st = $body['device_status'] ?? null;
if (is_array($st)) {
    try {
        db()->prepare('UPDATE devices SET pending_count = ?, rejected_count = ?, app_version = ? WHERE id = ? AND facility_id = ?')
            ->execute([max(0, (int)($st['pending'] ?? 0)), max(0, (int)($st['rejected'] ?? 0)), mb_substr((string)($st['app_version'] ?? ''), 0, 20), $tokenDevice, $facilityId]);
    } catch (Throwable $e) { /* database update 2 not run yet: ignore */ }
}

$since = $body['since'] ?? 0;
if (!is_numeric($since) || $since < 0) fail(400, 'bad_since', '"since" must be a number.');
$since = (int)$since;

$changes = $body['changes'] ?? [];
if (!is_array($changes)) fail(400, 'bad_changes', '"changes" must be an object.');
$total = 0;
foreach ($changes as $t => $rows) {
    if (!isset($tables[$t])) fail(400, 'bad_table', "Unknown table: $t");
    if (!is_array($rows)) fail(400, 'bad_changes', "\"$t\" must be a list.");
    $total += count($rows);
}
if ($total > MAX_ROWS_PER_PUSH) fail(413, 'too_many_rows', 'Send at most ' . MAX_ROWS_PER_PUSH . ' records per call.');

$pdo = db();
$saved = [];
$rejected = [];
$labTables = ['lab_tests', 'lab_orders', 'lab_order_items', 'lab_order_payments'];
$clinicalTables = ['patients', 'clinical_visits', 'clinical_services', 'clinical_bills', 'clinical_bill_items', 'clinical_payments', 'clinical_documents'];
$wholesaleTables = ['wholesale_orders'];
$vetTables = ['vet_clients', 'vet_animals', 'vet_visits'];
$hasLabChanges = false;
foreach ($labTables as $t) if (!empty($changes[$t])) { $hasLabChanges = true; break; }
$hasClinicalChanges = false;
foreach ($clinicalTables as $t) if (!empty($changes[$t])) { $hasClinicalChanges = true; break; }
$labFacility = false;
if ($hasLabChanges) {
    $f = $pdo->prepare('SELECT facility_type FROM facilities WHERE id = ? AND deleted = 0');
    $f->execute([$facilityId]);
    $labFacility = $f->fetchColumn() === 'laboratory';
}
$clinicalFacility = false;
if ($hasClinicalChanges) {
    $f = $pdo->prepare('SELECT facility_type FROM facilities WHERE id = ? AND deleted = 0');
    $f->execute([$facilityId]);
    $clinicalFacility = in_array($f->fetchColumn(), ['medical_clinic', 'maternity', 'dental', 'eye', 'medical_centre'], true);
}
$wholesaleFacility = false;
if (!empty($changes['wholesale_orders'])) { $f=$pdo->prepare('SELECT facility_type FROM facilities WHERE id = ? AND deleted = 0');$f->execute([$facilityId]);$wholesaleFacility=$f->fetchColumn()==='wholesale'; }
$vetFacility = false;
foreach ($vetTables as $t) if (!empty($changes[$t])) { $f=$pdo->prepare('SELECT facility_type FROM facilities WHERE id = ? AND deleted = 0');$f->execute([$facilityId]);$vetFacility=$f->fetchColumn()==='vet';break; }

// ---------------------------- PUSH ----------------------------
if ($total > 0) {
    $pdo->beginTransaction();
    lock_counter();
    foreach ($tables as $table => $_spec) {
        if (in_array($table, $labTables, true) && !$labFacility) {
            foreach ($changes[$table] ?? [] as $row) $rejected[$table][] = ['id' => is_array($row) ? ($row['id'] ?? null) : null, 'reason' => 'laboratory records require a laboratory facility'];
            continue;
        }
        if (in_array($table, $clinicalTables, true) && !$clinicalFacility) {
            foreach ($changes[$table] ?? [] as $row) $rejected[$table][] = ['id' => is_array($row) ? ($row['id'] ?? null) : null, 'reason' => 'clinical records require a clinical facility'];
            continue;
        }
        if (in_array($table, $wholesaleTables, true) && !$wholesaleFacility) {
            foreach ($changes[$table] ?? [] as $row) $rejected[$table][] = ['id' => is_array($row) ? ($row['id'] ?? null) : null, 'reason' => 'wholesale records require a wholesale facility'];
            continue;
        }
        if (in_array($table, $vetTables, true) && !$vetFacility) {
            foreach ($changes[$table] ?? [] as $row) $rejected[$table][] = ['id' => is_array($row) ? ($row['id'] ?? null) : null, 'reason' => 'veterinary records require a veterinary facility'];
            continue;
        }
        foreach ($changes[$table] ?? [] as $row) {
            $id = is_array($row) && is_string($row['id'] ?? null) ? $row['id'] : null;
            [$cols, $err] = normalize_row($table, $row, $facilityId, $tokenDevice);
            if (!$cols) { $rejected[$table][] = ['id' => $id, 'reason' => $err]; continue; }

            if ($table === 'facilities' && $cols['id'] !== $facilityId) {
                $rejected[$table][] = ['id' => $id, 'reason' => 'another facility']; continue;
            }

            if (in_array($table, ['clinical_visits', 'clinical_documents', 'clinical_bills'], true)) {
                $p = $pdo->prepare('SELECT patient_no FROM patients WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                $p->execute([$cols['patient_id'], $facilityId]);
                $patientNo = $p->fetchColumn();
                if ($patientNo === false || $patientNo !== $cols['patient_no']) { $rejected[$table][] = ['id' => $id, 'reason' => 'patient record does not match this facility']; continue; }
                if (in_array($table, ['clinical_documents', 'clinical_bills'], true) && $cols['visit_id'] !== '') {
                    $v = $pdo->prepare('SELECT patient_id FROM clinical_visits WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                    $v->execute([$cols['visit_id'], $facilityId]);
                    if ($v->fetchColumn() !== $cols['patient_id']) { $rejected[$table][] = ['id' => $id, 'reason' => 'visit does not belong to this patient']; continue; }
                }
            }

            $s = $pdo->prepare("SELECT " . (in_array($table, ['facilities', 'users', 'lab_order_items', 'clinical_documents', 'clinical_bills', 'expense_vouchers', 'payroll_records', 'wholesale_orders', 'vet_visits'], true) ? '*' : 'facility_id, updated_at') . " FROM `$table` WHERE id = ? FOR UPDATE");
            $s->execute([$cols['id']]);
            $existing = $s->fetch();

            if ($existing && $existing['facility_id'] !== $facilityId) {
                $rejected[$table][] = ['id' => $id, 'reason' => 'another facility']; continue;
            }
            if ($table === 'devices') {
                // Devices are only created by login/register. Here a device may rename or remove one.
                if (!$existing) { $rejected[$table][] = ['id' => $id, 'reason' => 'unknown device']; continue; }
                $cols = array_intersect_key($cols, array_flip(['label', 'deleted', 'updated_at', 'device_id']));
                if ($cols['updated_at'] > $existing['updated_at']) {
                    update_row('devices', $id, $cols);
                    if ($cols['deleted']) {
                        $pdo->prepare('UPDATE api_tokens SET revoked = 1 WHERE device_id = ? AND facility_id = ?')->execute([$id, $facilityId]);
                    }
                }
                $saved[$table][] = $id;
                continue;
            }

            if ($table === 'users') {
                // An older app version does not send these columns: keep what the server has.
                foreach (['position', 'permissions'] as $c) if ($existing && !array_key_exists($c, $row)) $cols[$c] = $existing[$c];
                $actor = actor_of_row($facilityId, 'users', $row);
                if (!$actor) { $rejected[$table][] = ['id' => $id, 'reason' => 'log in again to change people']; continue; }
                [$cols, $why] = check_user_change($actor, $existing ?: null, $cols);
                if (!$cols) { $rejected[$table][] = ['id' => $id, 'reason' => $why]; continue; }
                if (valid_login_key($row['login_key'] ?? null)) $cols['password_hash'] = password_hash($row['login_key'], PASSWORD_DEFAULT);
            }

            if ($table === 'facilities') {
                // Profile and licence are merged separately (see merge_facility in lib.php).
                $actor = actor_of_row($facilityId, 'facilities', $row);
                $merged = merge_facility($existing, $cols, $actor && (int)$actor['is_primary'] === 1);
                if ($merged) update_row('facilities', $cols['id'], $merged);
                $saved[$table][] = $cols['id'];
                continue;
            }

            if ($table === 'facility_documents') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor || (int)$actor['is_primary'] !== 1) { $rejected[$table][] = ['id' => $id, 'reason' => 'only the super admin can change certificates']; continue; }
            }
            if ($table === 'lab_tests') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor || (int)$actor['is_primary'] !== 1) { $rejected[$table][] = ['id' => $id, 'reason' => 'only the super admin can change the test catalogue']; continue; }
            }
            if ($table === 'clinical_services') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor || (int)$actor['is_primary'] !== 1) { $rejected[$table][] = ['id' => $id, 'reason' => 'only the super admin can change the service catalogue']; continue; }
            }
            if ($table === 'lab_order_items') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor) { $rejected[$table][] = ['id' => $id, 'reason' => 'log in again to change laboratory results']; continue; }
                $oldResult = $existing ? (string)$existing['result_status'] : 'pending';
                $newResult = (string)$cols['result_status'];
                if ($existing && $oldResult === 'released') {
                    $sameReleasedContent = lab_result_hash($cols) === (string)$existing['result_hash'];
                    if ($newResult !== 'amended' || $actor['role'] !== 'owner' || (int)$actor['is_primary'] !== 1 || !$sameReleasedContent || $cols['deleted']) {
                        $rejected[$table][] = ['id' => $id, 'reason' => 'only the super admin can mark an unchanged released result as amended']; continue;
                    }
                    $cols['result_hash'] = $existing['result_hash'];
                }
                if ($existing && $oldResult === 'amended' && (lab_result_hash($cols) !== (string)$existing['result_hash'] || $newResult !== 'amended')) {
                    $rejected[$table][] = ['id' => $id, 'reason' => 'amended result versions are immutable']; continue;
                }
                if ($existing && $oldResult === 'amended') $cols['result_hash'] = $existing['result_hash'];
                if ($oldResult === 'verified' && $newResult !== 'released') { $rejected[$table][] = ['id' => $id, 'reason' => 'verified results are locked until release']; continue; }
                if (!$existing && $cols['previous_result_id'] !== '') {
                    if ($actor['role'] !== 'owner' || (int)$actor['is_primary'] !== 1) { $rejected[$table][] = ['id' => $id, 'reason' => 'only the super admin can create a corrected result version']; continue; }
                    $prior = $pdo->prepare('SELECT order_id, test_id, result_status FROM lab_order_items WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                    $prior->execute([$cols['previous_result_id'], $facilityId]); $priorRow = $prior->fetch();
                    if (!$priorRow || $priorRow['order_id'] !== $cols['order_id'] || $priorRow['test_id'] !== $cols['test_id'] || !in_array($priorRow['result_status'], ['released', 'amended'], true)) {
                        $rejected[$table][] = ['id' => $id, 'reason' => 'corrected result must link to a released result for the same test']; continue;
                    }
                }
                if ($newResult === 'verified' || $newResult === 'released') {
                    if ($actor['role'] !== 'owner') { $rejected[$table][] = ['id' => $id, 'reason' => 'only an admin can verify or release results']; continue; }
                    if ($newResult === 'verified' && $oldResult !== 'entered') { $rejected[$table][] = ['id' => $id, 'reason' => 'enter the result before verification']; continue; }
                    if ($newResult === 'released' && $oldResult !== 'verified') { $rejected[$table][] = ['id' => $id, 'reason' => 'verify the result before release']; continue; }
                    $resultData = json_decode((string)$cols['result_data'], true);
                    $hasStructuredResult = is_array($resultData) && count(array_filter($resultData, static fn($value) => is_scalar($value) && trim((string)$value) !== '')) > 0;
                    if (trim((string)$cols['result_text']) === '' && !$hasStructuredResult) { $rejected[$table][] = ['id' => $id, 'reason' => 'a result is required before verification or release']; continue; }
                }
                if ($newResult === 'released') $cols['result_hash'] = lab_result_hash($cols);
            }
            if ($table === 'clinical_documents') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor) { $rejected[$table][] = ['id' => $id, 'reason' => 'log in again to issue or amend clinical documents']; continue; }
                if (!$existing && !in_array($cols['status'], ['draft', 'issued'], true)) { $rejected[$table][] = ['id' => $id, 'reason' => 'a document must be issued before it can be amended or voided']; continue; }
                if ($existing && $existing['status'] === 'draft' && in_array($cols['status'], ['amended', 'void'], true)) { $rejected[$table][] = ['id' => $id, 'reason' => 'a draft must be issued before it can be amended or voided']; continue; }
                if ((!$existing || $existing['status'] === 'draft') && $cols['status'] === 'issued' && $cols['issued_by'] !== $actor['username']) {
                    $rejected[$table][] = ['id' => $id, 'reason' => 'issued-by must match the logged-in person']; continue;
                }
                if ($existing && in_array($existing['status'], ['issued', 'amended', 'void'], true)) {
                    $sameContent = clinical_document_hash((string)$cols['doc_type'], (string)$cols['doc_no'], (string)$cols['payload_json']) === (string)$existing['content_hash'];
                    foreach (['patient_id', 'visit_id', 'patient_no', 'doc_type', 'doc_no', 'title', 'issued_at', 'issued_by', 'previous_document_id'] as $immutable) {
                        if ((string)($cols[$immutable] ?? '') !== (string)($existing[$immutable] ?? '')) $sameContent = false;
                    }
                    $allowedTransition = $existing['status'] === 'issued'
                        && in_array($cols['status'], ['amended', 'void'], true)
                        && $actor['role'] === 'owner'
                        && $sameContent;
                    if (!$allowedTransition || $cols['deleted']) { $rejected[$table][] = ['id' => $id, 'reason' => 'issued documents are immutable; an admin may amend or void without changing their content']; continue; }
                    $cols['content_hash'] = $existing['content_hash'];
                } elseif ($cols['status'] === 'issued') {
                    if ($cols['previous_document_id'] !== '') {
                        $prior = $pdo->prepare('SELECT facility_id, patient_id, doc_type, status FROM clinical_documents WHERE id = ? LIMIT 1');
                        $prior->execute([$cols['previous_document_id']]);
                        $priorRow = $prior->fetch();
                        if (!$priorRow || $priorRow['facility_id'] !== $facilityId || $priorRow['patient_id'] !== $cols['patient_id'] || $priorRow['doc_type'] !== $cols['doc_type'] || $priorRow['status'] !== 'amended') {
                            $rejected[$table][] = ['id' => $id, 'reason' => 'corrected form must link to an amended version for the same patient']; continue;
                        }
                    }
                    $cols['content_hash'] = clinical_document_hash((string)$cols['doc_type'], (string)$cols['doc_no'], (string)$cols['payload_json']);
                } else {
                    $cols['content_hash'] = '';
                }
            }
            if ($table === 'expense_vouchers') {
                $actor = actor_of_row($facilityId, $table, $row);
                $mayFinance = $actor && $actor['role'] === 'owner' && ((int)$actor['is_primary'] === 1 || in_array('finance', explode(',', (string)$actor['permissions']), true));
                if (!$mayFinance) { $rejected[$table][] = ['id' => $id, 'reason' => 'only an admin allowed to use Finance can issue expense vouchers']; continue; }
                if (!$existing) {
                    if ($cols['status'] !== 'issued' || $cols['issued_by'] !== $actor['username'] || $cols['approved_by'] !== $actor['username']) { $rejected[$table][] = ['id' => $id, 'reason' => 'new vouchers must be issued and approved by the logged-in finance admin']; continue; }
                    $cols['content_hash'] = expense_voucher_hash($cols);
                } else {
                    $sameContent = expense_voucher_hash($cols) === (string)$existing['content_hash'];
                    $idempotent = $sameContent && $cols['status'] === $existing['status'] && !$cols['deleted'];
                    $voiding = $existing['status'] === 'issued' && $cols['status'] === 'void' && $sameContent && !$cols['deleted'];
                    if (!$idempotent && !$voiding) { $rejected[$table][] = ['id' => $id, 'reason' => 'issued expense vouchers cannot be edited; an authorized finance admin can void them']; continue; }
                    $cols['content_hash'] = $existing['content_hash'];
                }
            }
            if ($table === 'payroll_records') {
                $actor = actor_of_row($facilityId, $table, $row);
                $mayFinance = $actor && $actor['role'] === 'owner' && ((int)$actor['is_primary'] === 1 || in_array('finance', explode(',', (string)$actor['permissions']), true));
                if (!$mayFinance) { $rejected[$table][] = ['id' => $id, 'reason' => 'only an admin allowed to use Finance can issue payroll records']; continue; }
                if (!$existing) {
                    if ($cols['status'] !== 'issued' || $cols['issued_by'] !== $actor['username'] || $cols['approved_by'] !== $actor['username']) { $rejected[$table][] = ['id' => $id, 'reason' => 'new payroll records must be issued and approved by the logged-in finance admin']; continue; }
                    $cols['content_hash'] = payroll_record_hash($cols);
                } else {
                    $sameContent = payroll_record_hash($cols) === (string)$existing['content_hash'];
                    $idempotent = $sameContent && $cols['status'] === $existing['status'] && !$cols['deleted'];
                    $voiding = $existing['status'] === 'issued' && $cols['status'] === 'void' && $sameContent && !$cols['deleted'];
                    if (!$idempotent && !$voiding) { $rejected[$table][] = ['id' => $id, 'reason' => 'issued payroll records cannot be edited; an authorized finance admin can void them']; continue; }
                    $cols['content_hash'] = $existing['content_hash'];
                }
            }
            if ($table === 'wholesale_orders') {
                $actor=actor_of_row($facilityId,$table,$row);
                if(!$actor){$rejected[$table][]=['id'=>$id,'reason'=>'log in again to save wholesale orders'];continue;}
                if(!$existing){
                    if($cols['status']!=='confirmed'||$cols['created_by']!==$actor['username']){$rejected[$table][]=['id'=>$id,'reason'=>'new wholesale orders must be confirmed by the logged-in user'];continue;}
                    $orderItems=json_decode((string)$cols['items_json'],true);$productsOk=true;
                    foreach($orderItems as $orderItem){$p=$pdo->prepare('SELECT id FROM products WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');$p->execute([$orderItem['product_id'],$facilityId]);if(!$p->fetchColumn()){$productsOk=false;break;}}
                    if(!$productsOk){$rejected[$table][]=['id'=>$id,'reason'=>'wholesale order contains a product missing from this facility'];continue;}
                    $cols['content_hash']=wholesale_order_hash($cols);
                }else{
                    $same=wholesale_order_hash($cols)===(string)$existing['content_hash'];
                    $sameStatus=$same&&$cols['status']===$existing['status']&&!$cols['deleted'];
                    $transition=$same&&$existing['status']==='confirmed'&&in_array($cols['status'],['fulfilled','cancelled'],true)&&!$cols['deleted'];
                    if(!$sameStatus&&!$transition){$rejected[$table][]=['id'=>$id,'reason'=>'confirmed wholesale order details are locked; only fulfil or cancel it'];continue;}
                    $cols['content_hash']=$existing['content_hash'];
                }
                if($cols['status']==='fulfilled'){
                    $sale=$pdo->prepare('SELECT buyer,total FROM sales WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');$sale->execute([$cols['sale_id'],$facilityId]);$saleRow=$sale->fetch();
                    if(!$saleRow||$saleRow['buyer']!==$cols['customer_name']||abs((float)$saleRow['total']-(float)$cols['total'])>0.01){$rejected[$table][]=['id'=>$id,'reason'=>'fulfilment must link to a matching stock sale'];continue;}
                }
            }
            if($table==='vet_clients'||$table==='vet_animals'){
                $actor=actor_of_row($facilityId,$table,$row);
                if(!$actor){$rejected[$table][]=['id'=>$id,'reason'=>'log in again to save veterinary records'];continue;}
                if($table==='vet_animals'){$c=$pdo->prepare('SELECT id FROM vet_clients WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');$c->execute([$cols['client_id'],$facilityId]);if(!$c->fetchColumn()){$rejected[$table][]=['id'=>$id,'reason'=>'animal owner record is missing'];continue;}}
            }
            if($table==='vet_visits'){
                $actor=actor_of_row($facilityId,$table,$row);
                if(!$actor||$cols['clinician']!==$actor['username']){$rejected[$table][]=['id'=>$id,'reason'=>'visit clinician must match the logged-in user'];continue;}
                $a=$pdo->prepare('SELECT client_id FROM vet_animals WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');$a->execute([$cols['animal_id'],$facilityId]);
                if($a->fetchColumn()!==$cols['client_id']){$rejected[$table][]=['id'=>$id,'reason'=>'visit animal and client do not match'];continue;}
                if($cols['sale_id']!==''){
                    if($existing&&$existing['status']!=='open'&&$cols['sale_id']!==$existing['sale_id']){$rejected[$table][]=['id'=>$id,'reason'=>'medicine sales can only be linked while the visit is open'];continue;}
                    $sale=$pdo->prepare('SELECT s.id FROM sales s JOIN vet_clients c ON c.id = ? AND c.facility_id = s.facility_id WHERE s.id = ? AND s.facility_id = ? AND s.deleted = 0 AND c.name = s.buyer LIMIT 1');$sale->execute([$cols['client_id'],$cols['sale_id'],$facilityId]);
                    if(!$sale->fetchColumn()){$rejected[$table][]=['id'=>$id,'reason'=>'linked medicine sale must belong to this veterinary client'];continue;}
                }
                if($existing&&$existing['status']==='closed'){
                    $same=vet_visit_hash($cols)===(string)$existing['content_hash'];
                    if($cols['status']==='void'&&$actor['role']==='owner'&&$same&&!$cols['deleted'])$cols['content_hash']=$existing['content_hash'];
                    elseif($cols['status']==='closed'&&$same&&!$cols['deleted'])$cols['content_hash']=$existing['content_hash'];
                    else{$rejected[$table][]=['id'=>$id,'reason'=>'closed veterinary visit is immutable; an admin may void it'];continue;}
                }elseif($cols['status']==='closed'){
                    if($cols['closed_by']!==$actor['username']){$rejected[$table][]=['id'=>$id,'reason'=>'visit sign-off must match the logged-in clinician'];continue;}
                    $cols['content_hash']=vet_visit_hash($cols);
                }elseif($cols['status']==='void'){$rejected[$table][]=['id'=>$id,'reason'=>'an open visit must be closed before it can be voided'];continue;}
            }
            if ($table === 'clinical_visits') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor) { $rejected[$table][] = ['id' => $id, 'reason' => 'log in again to save clinical visits']; continue; }
                if ($cols['clinician'] !== $actor['username']) { $rejected[$table][] = ['id' => $id, 'reason' => 'clinician must match the logged-in person']; continue; }
            }
            if ($table === 'clinical_bills') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor) { $rejected[$table][] = ['id' => $id, 'reason' => 'log in again to issue clinical bills']; continue; }
                if (!$existing && $cols['status'] !== 'issued') { $rejected[$table][] = ['id' => $id, 'reason' => 'a clinical bill must be issued before cancellation']; continue; }
                if (!$existing && $cols['issued_by'] !== $actor['username']) { $rejected[$table][] = ['id' => $id, 'reason' => 'issued-by must match the logged-in person']; continue; }
                if ($existing) {
                    $immutableSame = true;
                    foreach (['patient_id','visit_id','patient_no','bill_no','total','issued_at','issued_by','document_id'] as $field) if ((string)$cols[$field] !== (string)$existing[$field]) $immutableSame = false;
                    if (!$immutableSame || $existing['status'] !== 'issued' || $cols['status'] !== 'cancelled' || $actor['role'] !== 'owner' || $cols['deleted']) {
                        $rejected[$table][] = ['id' => $id, 'reason' => 'issued bills are locked; only an admin may cancel without changing their content']; continue;
                    }
                }
            }
            if ($table === 'clinical_bill_items') {
                $service = $pdo->prepare('SELECT id FROM clinical_services WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                $service->execute([$cols['service_id'], $facilityId]);
                if (!$service->fetchColumn()) { $rejected[$table][] = ['id' => $id, 'reason' => 'service is missing from this facility']; continue; }
                $b = $pdo->prepare('SELECT status FROM clinical_bills WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                $b->execute([$cols['bill_id'], $facilityId]);
                if ($b->fetchColumn() !== 'issued') { $rejected[$table][] = ['id' => $id, 'reason' => 'clinical bill is missing or cancelled']; continue; }
                if ($existing) { $rejected[$table][] = ['id' => $id, 'reason' => 'issued bill lines are locked']; continue; }
            }
            if ($table === 'clinical_payments') {
                $actor = actor_of_row($facilityId, $table, $row);
                if (!$actor || $cols['recorded_by'] !== $actor['username']) { $rejected[$table][] = ['id' => $id, 'reason' => 'payment recorder must match the logged-in person']; continue; }
                $b = $pdo->prepare('SELECT total, status FROM clinical_bills WHERE id = ? AND facility_id = ? AND deleted = 0 LIMIT 1');
                $b->execute([$cols['bill_id'], $facilityId]);
                $bill = $b->fetch();
                if (!$bill || $bill['status'] !== 'issued') { $rejected[$table][] = ['id' => $id, 'reason' => 'clinical bill is missing or cancelled']; continue; }
                $sum = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM clinical_payments WHERE bill_id = ? AND facility_id = ? AND deleted = 0');
                $sum->execute([$cols['bill_id'], $facilityId]);
                if (!$existing && (float)$sum->fetchColumn() + (float)$cols['amount'] > (float)$bill['total'] + 0.01) { $rejected[$table][] = ['id' => $id, 'reason' => 'payment exceeds the outstanding balance']; continue; }
                if ($existing) { $rejected[$table][] = ['id' => $id, 'reason' => 'payment records are immutable']; continue; }
            }

            if (!$existing) {
                insert_row($table, $cols);
            } elseif ($cols['updated_at'] > $existing['updated_at']) {
                update_row($table, $cols['id'], $cols);
            }
            // else: the server already has a newer copy. Still "saved" - the device gets
            // the newer copy in the pull below.
            $saved[$table][] = $cols['id'];
        }
    }
    $pdo->commit();
}

// ---------------------------- PULL ----------------------------
$all = [];
$cutoff = null; // a table with big rows (certificates) that had more waiting: stop the reply at its last row
foreach ($tables as $table => $_spec) {
    if ($table === 'payroll_records' && !$canPullPayroll) continue;
    $limit = PULL_LIMITS[$table] ?? PULL_LIMIT;
    $s = $pdo->prepare("SELECT * FROM `$table` WHERE facility_id = ? AND server_seq > ? ORDER BY server_seq LIMIT " . ($limit + 1));
    $s->execute([$facilityId, $since]);
    $rows = $s->fetchAll();
    if (count($rows) > $limit && $limit < PULL_LIMIT) {
        $rows = array_slice($rows, 0, $limit);
        $last = (int)$rows[$limit - 1]['server_seq'];
        $cutoff = $cutoff === null ? $last : min($cutoff, $last);
    }
    foreach ($rows as $r) $all[] = [(int)$r['server_seq'], $table, $r];
}
usort($all, fn($a, $b) => $a[0] <=> $b[0]);
$more = count($all) > PULL_LIMIT;
if ($cutoff !== null) {
    // rows after the cut are sent next time, so nothing between them is skipped
    $all = array_values(array_filter($all, fn($x) => $x[0] <= $cutoff));
    $more = true;
}
$all = array_slice($all, 0, PULL_LIMIT);

$out = [];
$cursor = $since;
foreach ($all as [$seq, $table, $r]) {
    $out[$table][] = row_to_json($table, $r);
    $cursor = $seq;
}

$reply = [
    'ok' => true,
    'saved' => (object)$saved,
    'rejected' => (object)$rejected,
    'changes' => (object)$out,
    'server_seq' => $cursor,
    'more' => $more,
    'server_time' => to_iso(now_ms()),
];
// Messages from RHS for this pharmacy (left out if the admin site is not installed yet).
if ($GLOBALS['sync_notices']) $reply['notices'] = array_values(array_unique($GLOBALS['sync_notices']));
$news = announcements_for($facilityId);
if ($news !== null) $reply['announcements'] = $news;
send_json(200, $reply);
