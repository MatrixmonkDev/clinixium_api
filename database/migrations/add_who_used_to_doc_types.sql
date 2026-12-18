-- Add who_used column to doc_types table
ALTER TABLE doc_types
ADD COLUMN who_used TINYINT DEFAULT 3 COMMENT '1=physician, 2=developer, 3=both' AFTER category,
ADD INDEX idx_who_used (who_used);

-- Update existing doc_types to have who_used = 3 (both) by default
UPDATE doc_types SET who_used = 3 WHERE who_used IS NULL;
