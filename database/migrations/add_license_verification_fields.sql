-- Add verification fields to physician_medical_licenses table
ALTER TABLE physician_medical_licenses
  ADD COLUMN verification_status ENUM('pending', 'verified', 'failed', 'manual_review') DEFAULT 'pending',
  ADD COLUMN verified_at DATETIME DEFAULT NULL,
  ADD COLUMN verification_error TEXT DEFAULT NULL,
  ADD COLUMN verification_raw_data JSON DEFAULT NULL,
  ADD INDEX idx_verification_status (verification_status),
  ADD INDEX idx_physician_verification (physician_id, verification_status);
