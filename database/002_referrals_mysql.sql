CREATE TABLE IF NOT EXISTS referrals (
  id VARCHAR(64) PRIMARY KEY,
  patient_name VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  from_facility_id VARCHAR(100) NOT NULL,
  to_facility_id VARCHAR(100) NOT NULL,
  payload JSON NOT NULL,
  INDEX idx_referrals_created (created_at),
  INDEX idx_referrals_status (status)
);
CREATE TABLE IF NOT EXISTS workspace_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  payload JSON NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(128) NOT NULL,
  details JSON NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  INDEX idx_audit_created (created_at)
);
