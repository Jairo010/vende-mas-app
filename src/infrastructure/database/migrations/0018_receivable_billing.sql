ALTER TABLE `receivables` ADD `billing_balance` real;--> statement-breakpoint
ALTER TABLE `receivables` ADD `billing_to_record` real DEFAULT 0 NOT NULL;