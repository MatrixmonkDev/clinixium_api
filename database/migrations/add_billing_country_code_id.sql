-- Add billing_country_code_id to developer_billing table
ALTER TABLE developer_billing
ADD COLUMN billing_country_code_id INT NULL AFTER billing_phone,
ADD INDEX idx_billing_country_code_id (billing_country_code_id);

-- Add foreign key constraint
ALTER TABLE developer_billing
ADD CONSTRAINT fk_billing_country_code FOREIGN KEY (billing_country_code_id) REFERENCES country_codes(id) ON DELETE SET NULL;
