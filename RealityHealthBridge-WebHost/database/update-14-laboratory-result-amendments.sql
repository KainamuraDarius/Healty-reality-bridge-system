-- REALITY HEALTH BRIDGE - database update 14 (audited laboratory result amendments)
-- Run ONCE after update 13 and BEFORE uploading the matching api/ and app files.

ALTER TABLE lab_order_items
  ADD COLUMN IF NOT EXISTS previous_result_id VARCHAR(36) NOT NULL DEFAULT '';
