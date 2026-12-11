-- ============================================
-- ADD physician_base_hourly_rate TO medical_departments TABLE
-- Allows admin to set separate rate for physicians
-- Admin commission = base_hourly_rate - physician_base_hourly_rate
-- ============================================

-- Add physician_base_hourly_rate column
ALTER TABLE `medical_departments`
  ADD COLUMN `physician_base_hourly_rate` DECIMAL(10,2) NULL DEFAULT NULL COMMENT 'Base hourly rate for physicians (what they receive)' AFTER `base_hourly_rate`;

-- Verify the change
DESCRIBE `medical_departments`;

-- Update existing departments to set physician rate (optional - admin can set via UI)
-- Example: Cardiology base rate $150, physician rate $130 (admin commission $20)
-- UPDATE `medical_departments` SET `physician_base_hourly_rate` = 130.00 WHERE `id` = 1;
-- UPDATE `medical_departments` SET `physician_base_hourly_rate` = 85.00 WHERE `id` = 2;
