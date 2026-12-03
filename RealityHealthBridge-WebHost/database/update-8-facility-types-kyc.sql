-- =====================================================================
--  REALITY HEALTH BRIDGE - database update 8 (facility types, verification / KYC)
--  Run ONCE in phpMyAdmin on rmsugnxf_rhb (click the database > SQL > paste > Go),
--  BEFORE uploading the new api/ files and the new RHS Admin files.
--  If you see "Duplicate column name 'facility_type'", this update was already run - fine.
-- =====================================================================

-- What kind of facility it is (pharmacy, drug shop, medical clinic ...), chosen at sign-up.
-- Verification (KYC): the facility sends its details and documents from the app
-- (kyc_details, kyc_submitted_at); REALITY HEALTH SYSTEM verifies or rejects it on the admin site
-- (kyc_status, kyc_note, kyc_reviewed_at, kyc_reviewed_by).
--   kyc_status: ''         = not submitted yet
--               submitted  = waiting for RHS
--               verified   = checked by RHS
--               rejected   = RHS asked for corrections (reason in kyc_note)
ALTER TABLE facilities
  ADD COLUMN facility_type    VARCHAR(30)  NOT NULL DEFAULT '' AFTER email,
  ADD COLUMN kyc_status       VARCHAR(12)  NOT NULL DEFAULT '' AFTER terms_accepted_by,
  ADD COLUMN kyc_details      TEXT         NULL AFTER kyc_status,
  ADD COLUMN kyc_submitted_at DATETIME(3)  NULL AFTER kyc_details,
  ADD COLUMN kyc_note         VARCHAR(500) NOT NULL DEFAULT '' AFTER kyc_submitted_at,
  ADD COLUMN kyc_reviewed_at  DATETIME(3)  NULL AFTER kyc_note,
  ADD COLUMN kyc_reviewed_by  VARCHAR(200) NOT NULL DEFAULT '' AFTER kyc_reviewed_at,
  ADD KEY idx_kyc (kyc_status);

-- Which verification document a certificate is (operating_licence, practising_licence,
-- business_registration, national_id); '' for other certificates.
ALTER TABLE facility_documents
  ADD COLUMN doc_type VARCHAR(30) NOT NULL DEFAULT '' AFTER kind;

-- Every facility registered before this update counts as verified. Each gets a new sync number
-- so its devices receive the change on their next sync.
START TRANSACTION;
SELECT value INTO @seq FROM sync_counter WHERE id = 1 FOR UPDATE;
UPDATE facilities
   SET kyc_status = 'verified', kyc_reviewed_at = UTC_TIMESTAMP(3),
       kyc_reviewed_by = 'Registered before verification started',
       server_seq = (@seq := @seq + 1)
 WHERE kyc_status = '';
UPDATE sync_counter SET value = @seq WHERE id = 1;
COMMIT;
