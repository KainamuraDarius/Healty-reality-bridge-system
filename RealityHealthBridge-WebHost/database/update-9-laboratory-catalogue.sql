-- =====================================================================
-- REALITY HEALTH BRIDGE - database update 9 (laboratory catalogue + orders)
-- Run ONCE in phpMyAdmin on the shared RHB database BEFORE uploading the new app files.
-- Safe to repeat: each table uses CREATE TABLE IF NOT EXISTS.
-- =====================================================================

CREATE TABLE IF NOT EXISTS lab_tests (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  code VARCHAR(40) NOT NULL DEFAULT '',
  name VARCHAR(200) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT '',
  sub_department VARCHAR(100) NOT NULL DEFAULT '',
  method VARCHAR(120) NOT NULL DEFAULT '',
  machine VARCHAR(120) NOT NULL DEFAULT '',
  sample_type VARCHAR(120) NOT NULL DEFAULT '',
  container VARCHAR(120) NOT NULL DEFAULT '',
  volume VARCHAR(80) NOT NULL DEFAULT '',
  fasting VARCHAR(80) NOT NULL DEFAULT '',
  collection_notes VARCHAR(500) NOT NULL DEFAULT '',
  sample_stability VARCHAR(160) NOT NULL DEFAULT '',
  turnaround_hours INT NOT NULL DEFAULT 0,
  price DECIMAL(14,2) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  template_json TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_code (facility_id, code),
  KEY idx_fac_dept (facility_id, department)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_orders (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  lab_no VARCHAR(40) NOT NULL DEFAULT '',
  patient_name VARCHAR(200) NOT NULL DEFAULT '',
  patient_no VARCHAR(40) NOT NULL DEFAULT '',
  age INT NOT NULL DEFAULT 0,
  sex VARCHAR(20) NOT NULL DEFAULT '',
  phone VARCHAR(100) NOT NULL DEFAULT '',
  requester VARCHAR(200) NOT NULL DEFAULT '',
  priority VARCHAR(12) NOT NULL DEFAULT 'routine',
  clinical_info VARCHAR(2000) NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'ordered',
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  ordered_by VARCHAR(100) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_fac_labno (facility_id, lab_no),
  KEY idx_fac_date (facility_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_order_items (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  order_id VARCHAR(36) NOT NULL,
  test_id VARCHAR(36) NOT NULL,
  test_code VARCHAR(40) NOT NULL DEFAULT '',
  test_name VARCHAR(200) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT '',
  unit_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  quantity INT NOT NULL DEFAULT 1,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted TINYINT(1) NOT NULL DEFAULT 0,
  server_seq BIGINT UNSIGNED NOT NULL,
  KEY idx_fac_seq (facility_id, server_seq),
  KEY idx_order (order_id),
  KEY idx_test (test_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_order_payments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  facility_id VARCHAR(36) NOT NULL,
  device_id VARCHAR(40) NOT NULL DEFAULT '',
  order_id VARCHAR(36) NOT NULL,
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
  KEY idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
