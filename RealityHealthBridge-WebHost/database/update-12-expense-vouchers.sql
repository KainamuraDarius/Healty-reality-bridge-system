-- REALITY HEALTH BRIDGE - database update 12 (issued expense vouchers)
-- Run ONCE after update 11 and BEFORE uploading the matching api/ files.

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
