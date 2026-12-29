<?php
// Facility types and verification (KYC). Must match the app's js/domain/facility-types.js and
// api/lib.php (FACILITY_TYPES, KYC_DOC_TYPES, KYC_DETAIL_KEYS).
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) { http_response_code(403); exit; }

const FACILITY_TYPE_LABELS = [
    'pharmacy'       => ['Pharmacy (retail)', 'outlet'],
    'drug_shop'      => ['Drug shop', 'outlet'],
    'wholesale'      => ['Wholesale pharmacy / distributor', 'outlet'],
    'vet'            => ['Veterinary drug shop / agro-vet', 'outlet'],
    'herbal'         => ['Herbal / complementary medicine shop', 'outlet'],
    'medical_clinic' => ['Medical clinic', 'clinic'],
    'maternity'      => ['Maternity home / nursing home', 'clinic'],
    'dental'         => ['Dental clinic', 'clinic'],
    'eye'            => ['Eye clinic', 'clinic'],
    'medical_centre' => ['Medical centre / polyclinic', 'clinic'],
    'laboratory'     => ['Laboratory / diagnostic centre', 'clinic'],
];
const KYC_DOC_LABELS = [
    'operating_licence'     => 'Facility operating licence',
    'practising_licence'    => 'Practising licence of the person in charge',
    'business_registration' => 'Business registration certificate (URSB)',
    'national_id'           => 'National ID of the owner or person in charge',
];
// Documents a facility of this type must send (the others are optional).
function kyc_required_docs(string $type): array {
    return $type === 'herbal' ? ['operating_licence'] : ['operating_licence', 'practising_licence'];
}
const KYC_DETAIL_LABELS = [
    'licenceNo' => 'Operating licence no.', 'district' => 'District', 'address' => 'Physical address', 'tin' => 'TIN',
    'inChargeName' => 'Person in charge', 'inChargeCadre' => 'Cadre / qualification', 'inChargeRegNo' => 'Professional registration no.',
    'inChargePhone' => 'Phone of person in charge',
];

function facility_type_name(?string $t): string { return FACILITY_TYPE_LABELS[$t ?? ''][0] ?? 'Type not chosen'; }

// Database update 8 run? (facility types and verification columns). Pages hide these parts until then.
function kyc_ready(): bool {
    static $ok = null;
    if ($ok === null) {
        try { db()->query('SELECT facility_type, kyc_status FROM facilities LIMIT 0'); db()->query('SELECT doc_type FROM facility_documents LIMIT 0'); $ok = true; }
        catch (Throwable $e) { $ok = false; }
    }
    return $ok;
}

// [label, badge tone] of a facility's verification.
function kyc_status_info(array $f): array {
    return match ($f['kyc_status'] ?? '') {
        'verified'  => ['Verified', 'success'],
        'submitted' => ['Awaiting verification', 'warning'],
        'rejected'  => ['Verification rejected', 'danger'],
        default     => ['Not submitted', ''],
    };
}
function kyc_details_of(array $f): array {
    $d = json_decode((string)($f['kyc_details'] ?? ''), true);
    return is_array($d) ? $d : [];
}
