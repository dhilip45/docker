CREATE DATABASE IF NOT EXISTS dockerbuild CHARACTER SET utf8mb4;
USE dockerbuild;

CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(64) PRIMARY KEY,
  v VARCHAR(512) NOT NULL
);

CREATE TABLE IF NOT EXISTS credentials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  type ENUM('Docker Hub','GitHub Container Registry','AWS Elastic Container Registry','Custom Private Registry') NOT NULL,
  url VARCHAR(255) NOT NULL,
  username VARCHAR(255) NOT NULL,
  secret_enc TEXT NOT NULL,            -- AES-256-GCM, never returned by the API
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS builds (
  id INT AUTO_INCREMENT PRIMARY KEY,
  repo VARCHAR(255) NOT NULL,
  url VARCHAR(255) NOT NULL,
  branch VARCHAR(120) NOT NULL,
  folder ENUM('Client','Server','Root','Custom') NOT NULL,
  dockerfile VARCHAR(255) NOT NULL,
  context_dir VARCHAR(255) NOT NULL,
  image VARCHAR(200) NOT NULL,
  tag VARCHAR(128) NOT NULL,
  status ENUM('Queued','Running','Success','Failed') NOT NULL DEFAULT 'Queued',
  duration_s INT NULL,
  log MEDIUMTEXT NULL,
  files_json JSON NULL,                -- generated previews only, no secret values
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (status), INDEX (repo), INDEX (created_at)
);

CREATE TABLE IF NOT EXISTS pushes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  image_ref VARCHAR(400) NOT NULL,
  credential_id INT NULL,
  status ENUM('Running','Success','Failed') NOT NULL DEFAULT 'Running',
  log MEDIUMTEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- CD: saved server connections. Secrets are AES-256-GCM encrypted and never returned by the API.
CREATE TABLE IF NOT EXISTS connections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  host VARCHAR(255) NOT NULL,
  port INT NOT NULL DEFAULT 22,
  username VARCHAR(64) NOT NULL,
  auth_type ENUM('key','password') NOT NULL,
  secret_enc TEXT NOT NULL,            -- private key PEM or password/token
  passphrase_enc TEXT NULL,
  key_filename VARCHAR(255) NULL,
  status ENUM('Not Tested','Connected','Disconnected','Authentication Failed') NOT NULL DEFAULT 'Not Tested',
  status_detail VARCHAR(255) NULL,
  last_tested TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_conn_name (name)
);

-- Trusted SSH host keys (trust on first use, confirmed by the user; changed keys are never auto-trusted)
CREATE TABLE IF NOT EXISTS known_hosts (
  host VARCHAR(255) NOT NULL,
  port INT NOT NULL,
  key_type VARCHAR(40) NOT NULL,
  fingerprint VARCHAR(100) NOT NULL,   -- SHA256:base64
  trusted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (host, port)
);

-- CD: deployments (future-ready; no code writes to these yet)
CREATE TABLE IF NOT EXISTS deployments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  connection_id INT NULL,
  image_ref VARCHAR(400) NOT NULL,
  status ENUM('Queued','Running','Success','Failed') NOT NULL DEFAULT 'Queued',
  log MEDIUMTEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (status), INDEX (created_at)
);
