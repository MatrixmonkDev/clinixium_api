-- Add NPI verification fields
ALTER TABLE physicians 
ADD COLUMN npi_verification_status ENUM('pending', 'verified', 'failed', 'manual_review') DEFAULT 'pending',
ADD COLUMN npi_verified_at DATETIME NULL,
ADD COLUMN npi_verification_error TEXT NULL,
ADD COLUMN npi_raw_data JSON NULL;

-- Add medical license verification fields (for future use)
ALTER TABLE physician_medical_licenses
ADD COLUMN verification_status ENUM('pending', 'verified', 'failed', 'manual_review') DEFAULT 'pending',
ADD COLUMN verified_at DATETIME NULL,
ADD COLUMN verification_error TEXT NULL,
ADD COLUMN verification_raw_data JSON NULL;
