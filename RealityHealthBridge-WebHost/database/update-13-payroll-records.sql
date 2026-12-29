-- REALITY HEALTH BRIDGE - database update 13 (restricted payroll records)
-- Run ONCE after update 12 and BEFORE uploading the matching api/ files.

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
