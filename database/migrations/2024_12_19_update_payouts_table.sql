-- Update payouts table for rate differentiation
-- Adds columns to track physician vs developer rates and amounts
-- Removes deprecated amount column

ALTER TABLE `payouts`
ADD COLUMN `physician_hourly_rate` decimal(10,2) DEFAULT NULL COMMENT 'Physician hourly rate from department',
ADD COLUMN `developer_hourly_rate` decimal(10,2) DEFAULT NULL COMMENT 'Developer hourly rate from project',
ADD COLUMN `physician_amount` decimal(12,2) DEFAULT NULL COMMENT 'Total amount physician receives',
ADD COLUMN `developer_amount` decimal(12,2) DEFAULT NULL COMMENT 'Total amount developer pays',
ADD COLUMN `hours_worked` decimal(5,2) DEFAULT NULL COMMENT 'Total hours worked (from form templates)';

-- Update assignment_id to be nullable for project-level payouts
ALTER TABLE `payouts` MODIFY COLUMN `assignment_id` int DEFAULT NULL COMMENT 'Reference to physician_case_assignments.id (nullable for project-level payouts)';

-- Remove deprecated amount column
ALTER TABLE `payouts` DROP COLUMN `amount`;
