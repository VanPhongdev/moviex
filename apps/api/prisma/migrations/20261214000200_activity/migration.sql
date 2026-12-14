ALTER TABLE `User` ADD COLUMN `historyRevision` INTEGER UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE `WatchHistory` ADD COLUMN `revision` INTEGER UNSIGNED NOT NULL DEFAULT 0;
CREATE INDEX `CommentReport_reporterId_commentId_type_state_idx`
  ON `CommentReport`(`reporterId`, `commentId`, `type`, `state`);
CREATE INDEX `MovieReport_reporterId_movieId_type_state_idx`
  ON `MovieReport`(`reporterId`, `movieId`, `type`, `state`);
