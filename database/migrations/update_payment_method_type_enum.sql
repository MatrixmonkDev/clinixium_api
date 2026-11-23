-- Update payment_method_type ENUM to only include card and ach payment methods
-- This migration restricts payment methods to card and ach only

ALTER TABLE developer_billing
MODIFY COLUMN payment_method_type ENUM('card', 'ach') NULL COMMENT 'Payment method type';
