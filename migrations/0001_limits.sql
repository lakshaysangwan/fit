CREATE TABLE `counters` (
	`key` text PRIMARY KEY NOT NULL,
	`used` integer NOT NULL,
	`resets_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_counters_resets_at` ON `counters` (`resets_at`);