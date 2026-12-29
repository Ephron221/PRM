CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  facility_id VARCHAR(100) NOT NULL,
  payload JSON NOT NULL,
  INDEX idx_patients_name (name)
);
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(40) NOT NULL,
  facility_id VARCHAR(64) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) PRIMARY KEY,
  payload JSON NOT NULL,
  expires_at BIGINT NOT NULL,
  INDEX idx_sessions_expiry (expires_at)
);
