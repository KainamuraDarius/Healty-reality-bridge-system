-- =====================================================================
--  REALITY HEALTH BRIDGE - MySQL schema
--  How to use: cPanel > phpMyAdmin > click database "rmsugnxf_rhb" on the
--  left > "SQL" tab > paste this whole file > Go.
--  Safe to run again: it only creates what is missing and deletes nothing.
-- =====================================================================
--
--  Columns every synced table has (explained simply):
--    id          - the record's own ID, created on the phone/computer that made it
--    facility_id - which pharmacy the record belongs to
--    device_id   - which phone/computer created or last changed it
--    created_at  - when it was first made (UTC)
--    updated_at  - when it was last changed (UTC). Newest one wins.
--    deleted     - 1 = deleted. Synced data is never truly removed, so every
--                  device learns about the delete.
--    server_seq  - a number the SERVER stamps on the row each time it is saved.
--                  Devices remember the highest number they have seen and ask
--                  "give me everything after number N".
--
--  Stock remaining is NOT stored anywhere. It is always calculated:
--    qty_received - sold (sale_items) + adjustments
--  so two devices selling at the same time can never overwrite each other.
-- =====================================================================

SET NAMES utf8mb4;

-- One shared counter that hands out server_seq numbers.
CREATE TABLE IF NOT EXISTS sync_counter (
  id    TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  value BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO sync_counter (id, value) VALUES (1, 0);

-- ---------------------------------------------------------------------
-- Pharmacy profile + licence. facility_id = id for this table.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facilities (
  id               VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id      VARCHAR(36)  NOT NULL,
  device_id        VARCHAR(40)  NOT NULL DEFAULT '',
  name             VARCHAR(200) NOT NULL DEFAULT '',
  slogan           VARCHAR(300) NOT NULL DEFAULT '',
  location         VARCHAR(300) NOT NULL DEFAULT '',
  contact          VARCHAR(100) NOT NULL DEFAULT '',
  email            VARCHAR(191) NOT NULL DEFAULT '',
  facility_type    VARCHAR(30)  NOT NULL DEFAULT '', -- pharmacy | drug_shop | wholesale | vet | herbal | medical_clinic | maternity | dental | eye | medical_centre | laboratory
  logo             MEDIUMTEXT   NULL,               -- small picture stored as text (data URL)
  stamp            MEDIUMTEXT   NULL,               -- digital stamp picture (data URL), printed on receipts/reports
  stamp_updated_at DATETIME(3)  NULL,               -- when the stamp last changed (newest wins)
  profile_updated_at DATETIME(3) NULL,              -- when the super admin (or RHS) last changed name/contacts/logo
  license_facility VARCHAR(200) NOT NULL DEFAULT '', -- pharmacy name the licence code was issued for
  license_expiry   DATE         NULL,
  license_trial    TINYINT(1)   NOT NULL DEFAULT 0,
  license_tier     VARCHAR(20)  NOT NULL DEFAULT '',
  max_devices      INT          NOT NULL DEFAULT 5,
  trial_used       TINYINT(1)   NOT NULL DEFAULT 0,
  license_updated_at DATETIME(3) NULL,               -- when the licence last changed (kept separate from the profile)
  license_source   VARCHAR(10)  NOT NULL DEFAULT '', -- trial | code | momo | admin | legacy
  license_code     VARCHAR(20)  NOT NULL DEFAULT '', -- activation code a device used, if any
  terms_version    VARCHAR(20)  NOT NULL DEFAULT '', -- privacy policy + terms version the facility agreed to (server sets it)
  terms_accepted_at DATETIME(3) NULL,
  terms_accepted_by VARCHAR(200) NOT NULL DEFAULT '',
  kyc_status       VARCHAR(12)  NOT NULL DEFAULT '', -- verification: '' | submitted | verified | rejected (set by RHS)
  kyc_details      TEXT         NULL,               -- licence no., district, address, person in charge (JSON, from the app)
  kyc_submitted_at DATETIME(3)  NULL,               -- when the super admin last submitted
  kyc_note         VARCHAR(500) NOT NULL DEFAULT '', -- RHS: reason for a rejection / note
  kyc_reviewed_at  DATETIME(3)  NULL,
  kyc_reviewed_by  VARCHAR(200) NOT NULL DEFAULT '',
  suspended        TINYINT(1)   NOT NULL DEFAULT 0,  -- set ONLY by the RHS admin site
  suspended_reason VARCHAR(300) NOT NULL DEFAULT '',
  created_at       DATETIME(3)  NOT NULL,
  updated_at       DATETIME(3)  NOT NULL,
  deleted          TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq       BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_email (email),
  KEY idx_kyc (kyc_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Logins (admins and staff).
--   pw_salt + pw_verifier : synced to every device so people can log in OFFLINE.
--                           The verifier is a one-way scramble, not the password.
--   password_hash         : server only, never sent to devices. Used by login.php.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id   VARCHAR(36)  NOT NULL,
  device_id     VARCHAR(40)  NOT NULL DEFAULT '',
  username      VARCHAR(100) NOT NULL,
  pw_salt       VARCHAR(64)  NOT NULL DEFAULT '',
  pw_verifier   VARCHAR(100) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NULL,
  role          ENUM('owner','staff') NOT NULL DEFAULT 'staff',  -- owner = Admin
  is_primary    TINYINT(1)   NOT NULL DEFAULT 0,                 -- 1 = main admin
  full_name     VARCHAR(200) NOT NULL DEFAULT '',
  contact       VARCHAR(100) NOT NULL DEFAULT '',
  email         VARCHAR(191) NOT NULL DEFAULT '',
  cadre         VARCHAR(100) NOT NULL DEFAULT '',                -- what they trained as, e.g. Nurse
  position      VARCHAR(100) NOT NULL DEFAULT '',                -- their job here, e.g. Administrator
  permissions   VARCHAR(200) NOT NULL DEFAULT '',                -- admins: areas the super admin ticked, e.g. "finance,reports"
  created_by    VARCHAR(100) NOT NULL DEFAULT '',
  created_at    DATETIME(3)  NOT NULL,
  updated_at    DATETIME(3)  NOT NULL,
  deleted       TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq    BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_user (facility_id, username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Phones/computers allowed to use a pharmacy. Created by the server when a
-- device logs in. device_code (A, B, C...) goes into patient numbers.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS devices (
  id           VARCHAR(40)  NOT NULL PRIMARY KEY,
  facility_id  VARCHAR(36)  NOT NULL,
  device_id    VARCHAR(40)  NOT NULL DEFAULT '',
  label        VARCHAR(100) NOT NULL DEFAULT '',
  device_code  VARCHAR(4)   NOT NULL,
  added_date   DATE         NULL,
  last_seen_at DATETIME(3)  NULL,
  pending_count  INT        NOT NULL DEFAULT 0,   -- records waiting to upload, as the device last reported
  rejected_count INT        NOT NULL DEFAULT 0,   -- records the server refused, as the device last reported
  app_version  VARCHAR(20)  NOT NULL DEFAULT '',
  created_at   DATETIME(3)  NOT NULL,
  updated_at   DATETIME(3)  NOT NULL,
  deleted      TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq   BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  UNIQUE KEY uq_fac_code (facility_id, device_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Products (drugs and supplies).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id            VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id   VARCHAR(36)  NOT NULL,
  device_id     VARCHAR(40)  NOT NULL DEFAULT '',
  name          VARCHAR(200) NOT NULL,
  form          VARCHAR(100) NOT NULL DEFAULT '',
  unit          VARCHAR(100) NOT NULL DEFAULT '',
  pack_size     VARCHAR(100) NOT NULL DEFAULT '',
  reorder_level INT          NOT NULL DEFAULT 0,
  created_at    DATETIME(3)  NOT NULL,
  updated_at    DATETIME(3)  NOT NULL,
  deleted       TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq    BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Stock received (one row per stock-in). No "qty remaining" column on purpose.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_batches (
  id            VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id   VARCHAR(36)   NOT NULL,
  device_id     VARCHAR(40)   NOT NULL DEFAULT '',
  product_id    VARCHAR(36)   NOT NULL,
  batch_no      VARCHAR(100)  NOT NULL DEFAULT '',
  expiry        DATE          NULL,
  cost_price    DECIMAL(14,2) NOT NULL DEFAULT 0,
  sell_price    DECIMAL(14,2) NOT NULL DEFAULT 0,
  qty_received  INT           NOT NULL DEFAULT 0,
  date_received DATE          NULL,
  supplier      VARCHAR(200)  NOT NULL DEFAULT '',
  received_by   VARCHAR(100)  NOT NULL DEFAULT '',
  created_at    DATETIME(3)   NOT NULL,
  updated_at    DATETIME(3)   NOT NULL,
  deleted       TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq    BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Sales. "Amount paid" is NOT stored: it is the sum of sale_payments.
-- items_rev: when a sale is edited, its items get a new revision tag and only
-- items with the sale's current items_rev count.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales (
  id                 VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id        VARCHAR(36)   NOT NULL,
  device_id          VARCHAR(40)   NOT NULL DEFAULT '',
  sale_date          DATETIME(3)   NOT NULL,
  patient_no         VARCHAR(40)   NOT NULL DEFAULT '',
  buyer              VARCHAR(200)  NOT NULL DEFAULT '',
  buyer_contact      VARCHAR(100)  NOT NULL DEFAULT '',
  diagnosis          VARCHAR(500)  NOT NULL DEFAULT '',
  additional_details TEXT          NULL,
  total              DECIMAL(14,2) NOT NULL DEFAULT 0,
  sold_by            VARCHAR(100)  NOT NULL DEFAULT '',
  sold_by_role       VARCHAR(20)   NOT NULL DEFAULT '',
  items_rev          VARCHAR(36)   NOT NULL DEFAULT '',
  created_at         DATETIME(3)   NOT NULL,
  updated_at         DATETIME(3)   NOT NULL,
  deleted            TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq         BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_date (facility_id, sale_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sale_items (
  id          VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)   NOT NULL,
  device_id   VARCHAR(40)   NOT NULL DEFAULT '',
  sale_id     VARCHAR(36)   NOT NULL,
  sale_rev    VARCHAR(36)   NOT NULL DEFAULT '',
  product_id  VARCHAR(36)   NOT NULL,
  batch_id    VARCHAR(36)   NOT NULL,
  qty         INT           NOT NULL DEFAULT 0,
  unit_price  DECIMAL(14,2) NOT NULL DEFAULT 0,
  cost        DECIMAL(14,2) NOT NULL DEFAULT 0,
  created_at  DATETIME(3)   NOT NULL,
  updated_at  DATETIME(3)   NOT NULL,
  deleted     TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_sale (sale_id),
  KEY idx_batch (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Every payment, including the first one at the time of sale.
CREATE TABLE IF NOT EXISTS sale_payments (
  id          VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)   NOT NULL,
  device_id   VARCHAR(40)   NOT NULL DEFAULT '',
  sale_id     VARCHAR(36)   NOT NULL,
  amount      DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid_at     DATETIME(3)   NOT NULL,
  recorded_by VARCHAR(100)  NOT NULL DEFAULT '',
  created_at  DATETIME(3)   NOT NULL,
  updated_at  DATETIME(3)   NOT NULL,
  deleted     TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_sale (sale_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Stock corrections: +5 found, -3 damaged, count corrections, etc.
CREATE TABLE IF NOT EXISTS adjustments (
  id          VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)  NOT NULL,
  device_id   VARCHAR(40)  NOT NULL DEFAULT '',
  batch_id    VARCHAR(36)  NOT NULL,
  product_id  VARCHAR(36)  NOT NULL,
  qty_change  INT          NOT NULL DEFAULT 0,
  reason      VARCHAR(300) NOT NULL DEFAULT '',
  adjusted_by VARCHAR(100) NOT NULL DEFAULT '',
  created_at  DATETIME(3)  NOT NULL,
  updated_at  DATETIME(3)  NOT NULL,
  deleted     TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_batch (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Operational certificates / licences uploaded by the facility (picture or PDF).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facility_documents (
  id          VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)  NOT NULL,
  device_id   VARCHAR(40)  NOT NULL DEFAULT '',
  kind        VARCHAR(20)  NOT NULL DEFAULT 'certificate',
  doc_type    VARCHAR(30)  NOT NULL DEFAULT '',          -- verification document: operating_licence | practising_licence | business_registration | national_id
  title       VARCHAR(200) NOT NULL DEFAULT '',   -- e.g. "NDA operating licence 2026"
  file_name   VARCHAR(200) NOT NULL DEFAULT '',
  mime        VARCHAR(100) NOT NULL DEFAULT '',
  size_bytes  INT          NOT NULL DEFAULT 0,
  data        MEDIUMTEXT   NULL,                   -- the file as text (data URL), at most 2 MB
  valid_until DATE         NULL,
  uploaded_by VARCHAR(100) NOT NULL DEFAULT '',
  created_at  DATETIME(3)  NOT NULL,
  updated_at  DATETIME(3)  NOT NULL,
  deleted     TINYINT(1)   NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Clinical patient register, visits and issued forms/reports.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  patient_no VARCHAR(40) NOT NULL DEFAULT '',
  full_name VARCHAR(200) NOT NULL DEFAULT '',
  sex VARCHAR(20) NOT NULL DEFAULT '',
  date_of_birth DATE NULL,
  phone VARCHAR(100) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  next_of_kin VARCHAR(200) NOT NULL DEFAULT '',
  next_of_kin_phone VARCHAR(100) NOT NULL DEFAULT '',
  allergies VARCHAR(2000) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_patient_no (facility_id, patient_no),
  KEY idx_fac_name (facility_id, full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_visits (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  patient_id VARCHAR(36) NOT NULL,
  patient_no VARCHAR(40) NOT NULL DEFAULT '',
  visit_no VARCHAR(40) NOT NULL DEFAULT '',
  visit_date DATETIME(3) NOT NULL,
  department VARCHAR(100) NOT NULL DEFAULT '',
  visit_type VARCHAR(80) NOT NULL DEFAULT '',
  chief_complaint VARCHAR(2000) NOT NULL DEFAULT '',
  history VARCHAR(5000) NOT NULL DEFAULT '',
  review_of_systems VARCHAR(5000) NOT NULL DEFAULT '',
  medical_history VARCHAR(3000) NOT NULL DEFAULT '',
  drug_history VARCHAR(3000) NOT NULL DEFAULT '',
  family_social_history VARCHAR(3000) NOT NULL DEFAULT '',
  vitals_json VARCHAR(3000) NOT NULL DEFAULT '',
  examination VARCHAR(5000) NOT NULL DEFAULT '',
  assessment VARCHAR(5000) NOT NULL DEFAULT '',
  investigations VARCHAR(3000) NOT NULL DEFAULT '',
  plan VARCHAR(5000) NOT NULL DEFAULT '',
  disposition VARCHAR(500) NOT NULL DEFAULT '',
  follow_up VARCHAR(500) NOT NULL DEFAULT '',
  clinician VARCHAR(100) NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'open',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_patient (facility_id, patient_id),
  KEY idx_fac_date (facility_id, visit_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_services (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  code VARCHAR(40) NOT NULL DEFAULT '',
  name VARCHAR(200) NOT NULL DEFAULT '',
  department VARCHAR(100) NOT NULL DEFAULT '',
  description VARCHAR(500) NOT NULL DEFAULT '',
  price DECIMAL(14,2) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_code (facility_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_bills (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  patient_id VARCHAR(36) NOT NULL,
  visit_id VARCHAR(36) NOT NULL DEFAULT '',
  patient_no VARCHAR(40) NOT NULL DEFAULT '',
  bill_no VARCHAR(50) NOT NULL DEFAULT '',
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'issued',
  issued_at DATETIME(3) NOT NULL,
  issued_by VARCHAR(100) NOT NULL DEFAULT '',
  document_id VARCHAR(36) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_patient (facility_id, patient_id),
  KEY idx_fac_billno (facility_id, bill_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_bill_items (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  bill_id VARCHAR(36) NOT NULL,
  service_id VARCHAR(36) NOT NULL,
  service_code VARCHAR(40) NOT NULL DEFAULT '',
  service_name VARCHAR(200) NOT NULL DEFAULT '',
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_bill (bill_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_payments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  bill_id VARCHAR(36) NOT NULL,
  amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid_at DATETIME(3) NOT NULL,
  method VARCHAR(20) NOT NULL DEFAULT 'cash',
  reference VARCHAR(100) NOT NULL DEFAULT '',
  recorded_by VARCHAR(100) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_bill (bill_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_documents (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  patient_id VARCHAR(36) NOT NULL,
  visit_id VARCHAR(36) NOT NULL DEFAULT '',
  patient_no VARCHAR(40) NOT NULL DEFAULT '',
  doc_type VARCHAR(30) NOT NULL,
  doc_no VARCHAR(50) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL DEFAULT '',
  payload_json MEDIUMTEXT NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'draft',
  issued_at DATETIME(3) NULL,
  issued_by VARCHAR(100) NOT NULL DEFAULT '',
  previous_document_id VARCHAR(36) NOT NULL DEFAULT '',
  content_hash CHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_patient (facility_id, patient_id),
  KEY idx_fac_docno (facility_id, doc_no),
  KEY idx_previous (previous_document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Laboratory catalogue, orders and payments. Test and price snapshots stay
-- with each order so editing the catalogue never changes an issued bill.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lab_tests (
  id               VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id      VARCHAR(36)   NOT NULL,
  device_id        VARCHAR(40)   NOT NULL DEFAULT '',
  code             VARCHAR(40)   NOT NULL DEFAULT '',
  name             VARCHAR(200)  NOT NULL DEFAULT '',
  department       VARCHAR(80)   NOT NULL DEFAULT '',
  sub_department   VARCHAR(100)  NOT NULL DEFAULT '',
  method           VARCHAR(120)  NOT NULL DEFAULT '',
  machine          VARCHAR(120)  NOT NULL DEFAULT '',
  sample_type      VARCHAR(120)  NOT NULL DEFAULT '',
  container        VARCHAR(120)  NOT NULL DEFAULT '',
  volume           VARCHAR(80)   NOT NULL DEFAULT '',
  fasting          VARCHAR(80)   NOT NULL DEFAULT '',
  collection_notes VARCHAR(500)  NOT NULL DEFAULT '',
  sample_stability VARCHAR(160)  NOT NULL DEFAULT '',
  turnaround_hours INT           NOT NULL DEFAULT 0,
  price            DECIMAL(14,2) NOT NULL DEFAULT 0,
  active           TINYINT(1)    NOT NULL DEFAULT 1,
  template_json    TEXT NOT NULL,
  created_at       DATETIME(3)   NOT NULL,
  updated_at       DATETIME(3)   NOT NULL,
  deleted          TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq       BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_code (facility_id, code),
  KEY idx_fac_dept (facility_id, department)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_orders (
  id            VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id   VARCHAR(36)   NOT NULL,
  device_id     VARCHAR(40)   NOT NULL DEFAULT '',
  lab_no        VARCHAR(40)   NOT NULL DEFAULT '',
  patient_name  VARCHAR(200)  NOT NULL DEFAULT '',
  patient_no    VARCHAR(40)   NOT NULL DEFAULT '',
  age           INT           NOT NULL DEFAULT 0,
  sex           VARCHAR(20)   NOT NULL DEFAULT '',
  phone         VARCHAR(100)  NOT NULL DEFAULT '',
  requester     VARCHAR(200)  NOT NULL DEFAULT '',
  priority      VARCHAR(12)   NOT NULL DEFAULT 'routine',
  clinical_info VARCHAR(2000) NOT NULL DEFAULT '',
  status        VARCHAR(12)   NOT NULL DEFAULT 'ordered',
  total         DECIMAL(14,2) NOT NULL DEFAULT 0,
  ordered_by    VARCHAR(100)  NOT NULL DEFAULT '',
  created_at    DATETIME(3)   NOT NULL,
  updated_at    DATETIME(3)   NOT NULL,
  deleted       TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq    BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_labno (facility_id, lab_no),
  KEY idx_fac_date (facility_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_order_items (
  id          VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)   NOT NULL,
  device_id   VARCHAR(40)   NOT NULL DEFAULT '',
  order_id    VARCHAR(36)   NOT NULL,
  test_id     VARCHAR(36)   NOT NULL,
  test_code   VARCHAR(40)   NOT NULL DEFAULT '',
  test_name   VARCHAR(200)  NOT NULL DEFAULT '',
  department  VARCHAR(80)   NOT NULL DEFAULT '',
  unit_price  DECIMAL(14,2) NOT NULL DEFAULT 0,
  quantity    INT           NOT NULL DEFAULT 1,
  line_total  DECIMAL(14,2) NOT NULL DEFAULT 0,
  template_json TEXT NOT NULL,
  specimen_status VARCHAR(12) NOT NULL DEFAULT 'pending',
  specimen_type VARCHAR(120) NOT NULL DEFAULT '',
  collected_at DATETIME(3) NULL,
  collected_by VARCHAR(100) NOT NULL DEFAULT '',
  received_at DATETIME(3) NULL,
  rejection_reason VARCHAR(500) NOT NULL DEFAULT '',
  result_status VARCHAR(12) NOT NULL DEFAULT 'pending',
  previous_result_id VARCHAR(36) NOT NULL DEFAULT '',
  result_data TEXT NOT NULL,
  result_text VARCHAR(8000) NOT NULL DEFAULT '',
  interpretation VARCHAR(2000) NOT NULL DEFAULT '',
  technologist VARCHAR(100) NOT NULL DEFAULT '',
  verified_by VARCHAR(100) NOT NULL DEFAULT '',
  verified_at DATETIME(3) NULL,
  released_at DATETIME(3) NULL,
  result_hash CHAR(64) NOT NULL DEFAULT '',
  created_at  DATETIME(3)   NOT NULL,
  updated_at  DATETIME(3)   NOT NULL,
  deleted     TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_order (order_id),
  KEY idx_test (test_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_order_payments (
  id          VARCHAR(36)   NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36)   NOT NULL,
  device_id   VARCHAR(40)   NOT NULL DEFAULT '',
  order_id    VARCHAR(36)   NOT NULL,
  amount      DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid_at     DATETIME(3)   NOT NULL,
  method      VARCHAR(20)   NOT NULL DEFAULT 'cash',
  reference   VARCHAR(100)  NOT NULL DEFAULT '',
  recorded_by VARCHAR(100)  NOT NULL DEFAULT '',
  created_at  DATETIME(3)   NOT NULL,
  updated_at  DATETIME(3)   NOT NULL,
  deleted     TINYINT(1)    NOT NULL DEFAULT 0,
  server_seq  BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS expense_vouchers (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  voucher_no VARCHAR(50) NOT NULL DEFAULT '',
  expense_date DATE NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT '',
  payee VARCHAR(200) NOT NULL DEFAULT '',
  reference VARCHAR(100) NOT NULL DEFAULT '',
  method VARCHAR(20) NOT NULL DEFAULT 'cash',
  items_json MEDIUMTEXT NOT NULL,
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'issued',
  issued_at DATETIME(3) NOT NULL,
  issued_by VARCHAR(100) NOT NULL DEFAULT '',
  approved_by VARCHAR(100) NOT NULL DEFAULT '',
  content_hash CHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_date (facility_id, expense_date),
  KEY idx_fac_voucher (facility_id, voucher_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payroll_records (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  payroll_no VARCHAR(50) NOT NULL DEFAULT '',
  pay_period VARCHAR(7) NOT NULL DEFAULT '',
  employee_no VARCHAR(60) NOT NULL DEFAULT '',
  employee_name VARCHAR(200) NOT NULL DEFAULT '',
  days_worked INT NOT NULL DEFAULT 0,
  earnings_json MEDIUMTEXT NOT NULL,
  deductions_json MEDIUMTEXT NOT NULL,
  gross_pay DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_deductions DECIMAL(14,2) NOT NULL DEFAULT 0,
  net_pay DECIMAL(14,2) NOT NULL DEFAULT 0,
  method VARCHAR(20) NOT NULL DEFAULT 'cash',
  reference VARCHAR(100) NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'issued',
  issued_at DATETIME(3) NOT NULL,
  issued_by VARCHAR(100) NOT NULL DEFAULT '',
  approved_by VARCHAR(100) NOT NULL DEFAULT '',
  content_hash CHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_period (facility_id, pay_period),
  KEY idx_fac_payroll (facility_id, payroll_no),
  KEY idx_fac_employee (facility_id, employee_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS wholesale_orders (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  order_no VARCHAR(50) NOT NULL DEFAULT '',
  customer_name VARCHAR(200) NOT NULL DEFAULT '',
  contact VARCHAR(100) NOT NULL DEFAULT '',
  order_date DATE NOT NULL,
  expected_date DATE NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'confirmed',
  items_json MEDIUMTEXT NOT NULL,
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes VARCHAR(2000) NOT NULL DEFAULT '',
  sale_id VARCHAR(36) NOT NULL DEFAULT '',
  created_by VARCHAR(100) NOT NULL DEFAULT '',
  content_hash CHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_order (facility_id, order_no),
  KEY idx_fac_date (facility_id, order_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vet_clients (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  client_no VARCHAR(50) NOT NULL DEFAULT '',
  name VARCHAR(200) NOT NULL DEFAULT '',
  phone VARCHAR(100) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  notes VARCHAR(2000) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_client (facility_id, client_no),
  KEY idx_fac_name (facility_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vet_animals (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  client_id VARCHAR(36) NOT NULL,
  animal_no VARCHAR(50) NOT NULL DEFAULT '',
  name VARCHAR(160) NOT NULL DEFAULT '',
  species VARCHAR(100) NOT NULL DEFAULT '',
  breed VARCHAR(100) NOT NULL DEFAULT '',
  sex VARCHAR(12) NOT NULL DEFAULT 'unknown',
  date_of_birth DATE NULL,
  weight_kg DECIMAL(8,2) NOT NULL DEFAULT 0,
  notes VARCHAR(2000) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_client (facility_id, client_id),
  KEY idx_fac_animal (facility_id, animal_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vet_visits (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  visit_no VARCHAR(50) NOT NULL DEFAULT '',
  client_id VARCHAR(36) NOT NULL,
  animal_id VARCHAR(36) NOT NULL,
  visit_date DATETIME(3) NOT NULL,
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  history VARCHAR(4000) NOT NULL DEFAULT '',
  findings VARCHAR(4000) NOT NULL DEFAULT '',
  diagnosis VARCHAR(2000) NOT NULL DEFAULT '',
  treatment VARCHAR(4000) NOT NULL DEFAULT '',
  medicines_json TEXT NOT NULL,
  follow_up DATE NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'open',
  clinician VARCHAR(100) NOT NULL DEFAULT '',
  closed_at DATETIME(3) NULL,
  closed_by VARCHAR(100) NOT NULL DEFAULT '',
  sale_id VARCHAR(36) NOT NULL DEFAULT '',
  content_hash CHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_animal (facility_id, animal_id),
  KEY idx_fac_visit (facility_id, visit_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- SERVER-ONLY tables (never synced to devices)
-- =====================================================================

-- Login tokens. Only a SHA-256 fingerprint of each token is stored.
CREATE TABLE IF NOT EXISTS api_tokens (
  token_hash   CHAR(64)    NOT NULL PRIMARY KEY,
  facility_id  VARCHAR(36) NOT NULL,
  user_id      VARCHAR(36) NOT NULL,
  device_id    VARCHAR(40) NOT NULL,
  created_at   DATETIME(3) NOT NULL,
  last_used_at DATETIME(3) NOT NULL,
  expires_at   DATETIME(3) NOT NULL,
  revoked      TINYINT(1)  NOT NULL DEFAULT 0,
  KEY idx_device (device_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Online subscription payments (Nylon Pay), server only. One row per payment a facility starts in the app.
CREATE TABLE IF NOT EXISTS payment_requests (
  id              VARCHAR(36)  NOT NULL PRIMARY KEY,  -- also the "reference" sent to Nylon Pay
  facility_id     VARCHAR(36)  NOT NULL,
  user_id         VARCHAR(36)  NOT NULL DEFAULT '',   -- who started it
  device_id       VARCHAR(40)  NOT NULL DEFAULT '',
  kind            VARCHAR(10)  NOT NULL DEFAULT 'setup', -- setup (new plan / upgrade) | renewal
  package         VARCHAR(20)  NOT NULL DEFAULT '',
  months          INT          NOT NULL DEFAULT 1,
  amount          INT          NOT NULL,              -- UGX, set by the server from the plan
  currency        VARCHAR(3)   NOT NULL DEFAULT 'UGX',
  phone           VARCHAR(20)  NOT NULL DEFAULT '',
  status          VARCHAR(20)  NOT NULL DEFAULT 'starting', -- starting|pending|processing|on_hold|successful|failed|cancelled
  nylon_id        VARCHAR(64)  NOT NULL DEFAULT '',
  operator_tid    VARCHAR(64)  NOT NULL DEFAULT '',   -- MTN / Airtel transaction ID
  failure_reason  VARCHAR(300) NOT NULL DEFAULT '',
  last_error      VARCHAR(300) NOT NULL DEFAULT '',
  licence_applied TINYINT(1)   NOT NULL DEFAULT 0,    -- 1 = the licence was renewed for this payment
  licence_until   DATE         NULL,
  paid_at         DATETIME(3)  NULL,
  last_checked_at DATETIME(3)  NULL,
  created_at      DATETIME(3)  NOT NULL,
  updated_at      DATETIME(3)  NOT NULL,
  KEY idx_fac_time (facility_id, created_at),
  KEY idx_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Failed logins, to slow down password guessing.
CREATE TABLE IF NOT EXISTS login_attempts (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ip           VARCHAR(45) NOT NULL,
  attempted_at DATETIME(3) NOT NULL,
  KEY idx_ip_time (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Server only (never synced to phones). Feedback and star ratings people send from the app
-- (Settings -> Feedback & rating). Read by RHS super admins on the admin site (feedback.php).
CREATE TABLE IF NOT EXISTS app_feedback (
  id           VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id  VARCHAR(36)  NOT NULL,
  user_id      VARCHAR(36)  NOT NULL DEFAULT '',
  user_name    VARCHAR(200) NOT NULL DEFAULT '',   -- as it was when they sent it
  user_role    VARCHAR(20)  NOT NULL DEFAULT '',   -- Super admin | Admin | Staff
  device_id    VARCHAR(40)  NOT NULL DEFAULT '',
  rating       TINYINT      NOT NULL,              -- 1 to 5 stars
  category     VARCHAR(20)  NOT NULL DEFAULT 'general', -- general | idea | problem | praise
  message      TEXT         NULL,
  app_version  VARCHAR(20)  NOT NULL DEFAULT '',
  status       VARCHAR(10)  NOT NULL DEFAULT 'new',     -- new | read
  reviewed_by  VARCHAR(200) NOT NULL DEFAULT '',   -- the RHS admin who marked it read
  reviewed_at  DATETIME(3)  NULL,
  created_at   DATETIME(3)  NOT NULL,
  KEY idx_time (created_at),
  KEY idx_status (status, created_at),
  KEY idx_fac_time (facility_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Server only (never synced to phones). A facility's super admin asks RHS to delete the
-- facility's data (app: Settings -> Privacy). RHS handles it on the admin site (privacy.php).
-- Kept after the facility is erased, as the record that the request was carried out.
CREATE TABLE IF NOT EXISTS data_requests (
  id            VARCHAR(36)  NOT NULL PRIMARY KEY,
  facility_id   VARCHAR(36)  NOT NULL,
  facility_name VARCHAR(200) NOT NULL DEFAULT '',  -- as it was when they asked
  user_id       VARCHAR(36)  NOT NULL DEFAULT '',
  user_name     VARCHAR(200) NOT NULL DEFAULT '',
  contact       VARCHAR(200) NOT NULL DEFAULT '',  -- phone / email RHS should use to confirm
  kind          VARCHAR(20)  NOT NULL DEFAULT 'delete',
  reason        TEXT         NULL,
  status        VARCHAR(12)  NOT NULL DEFAULT 'open',  -- open | done | cancelled
  admin_note    VARCHAR(500) NOT NULL DEFAULT '',
  handled_by    VARCHAR(200) NOT NULL DEFAULT '',
  handled_at    DATETIME(3)  NULL,
  created_at    DATETIME(3)  NOT NULL,
  KEY idx_status (status, created_at),
  KEY idx_fac (facility_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
