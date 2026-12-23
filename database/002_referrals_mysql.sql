CREATE TABLE IF NOT EXISTS referrals (
  id VARCHAR(64) PRIMARY KEY,
  patient_name VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  payload JSON NOT NULL,
  INDEX idx_referrals_created (created_at),
  INDEX idx_referrals_status (status)
);
CREATE TABLE IF NOT EXISTS workspace_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  payload JSON NOT NULL
);
