-- Add anonymous_name column to physicians table
-- This adds a persistent anonymous identifier for each physician
-- Format: CLINIXIUMP{random_number} (e.g., CLINIXIUMP8472)

ALTER TABLE `physicians`
  ADD COLUMN `anonymous_name` varchar(20) DEFAULT NULL COMMENT 'Anonymous identifier for developer privacy (e.g., CLINIXIUMP8472)',
  ADD UNIQUE KEY `unique_anonymous_name` (`anonymous_name`);

-- Generate random anonymous names for all existing physicians
UPDATE `physicians`
SET `anonymous_name` = CONCAT('CLINIXIUMP', LPAD(FLOOR(RAND() * 999999), 6, '0'))
WHERE `anonymous_name` IS NULL;

-- Handle any potential duplicates by regenerating
-- Run this if duplicate errors occur during the update above
-- (This is a fallback, the UPDATE above should handle most cases)
