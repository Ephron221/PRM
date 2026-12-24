CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  payload JSON NOT NULL,
  INDEX idx_patients_name (name)
);
