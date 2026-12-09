ALTER TABLE `payments` ADD `receipt_id` text;--> statement-breakpoint
CREATE INDEX `payments_receipt_id_idx` ON `payments` (`receipt_id`);--> statement-breakpoint
UPDATE `payments` SET `receipt_id` = `id` WHERE `receipt_id` IS NULL;