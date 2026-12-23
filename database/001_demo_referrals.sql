CREATE TABLE IF NOT EXISTS demo_referrals (
  id VARCHAR(24) PRIMARY KEY,
  payload JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_demo_referrals_created (created_at)
);
