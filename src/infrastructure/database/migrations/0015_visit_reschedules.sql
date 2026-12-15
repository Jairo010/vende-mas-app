CREATE TABLE `visit_reschedules` (
	`visit_id` text NOT NULL,
	`from_day` text NOT NULL,
	PRIMARY KEY(`visit_id`, `from_day`)
);
--> statement-breakpoint
CREATE INDEX `visit_reschedules_from_day_idx` ON `visit_reschedules` (`from_day`);