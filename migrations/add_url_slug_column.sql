-- Add url_slug column to validation_projects table
-- This migration adds a url_slug field for SEO-friendly URLs

ALTER TABLE `validation_projects`
  ADD COLUMN `url_slug` varchar(255) DEFAULT NULL AFTER `project_title`,
  ADD UNIQUE KEY `unique_url_slug` (`url_slug`);

-- Generate url_slug for existing projects (optional)
-- Run this if you want to backfill existing projects
UPDATE `validation_projects`
SET `url_slug` = LOWER(REPLACE(REPLACE(REPLACE(REPLACE(project_title, ' ', '-'), '/', '-'), '_', '-'), '--', '-'))
WHERE `url_slug` IS NULL;
