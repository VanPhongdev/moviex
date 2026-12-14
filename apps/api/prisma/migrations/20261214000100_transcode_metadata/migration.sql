ALTER TABLE `TranscodeJob`
  ADD COLUMN `progress` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN `probe` JSON NULL,
  ADD CONSTRAINT transcode_progress CHECK (`progress` <= 100);
