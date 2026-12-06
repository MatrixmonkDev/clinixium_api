-- Add state_id field to physician_medical_licenses table
ALTER TABLE physician_medical_licenses
  ADD COLUMN state_id INT DEFAULT NULL AFTER state,
  ADD INDEX idx_state_id (state_id),
  ADD FOREIGN KEY (state_id) REFERENCES states(id) ON DELETE SET NULL ON UPDATE CASCADE;
