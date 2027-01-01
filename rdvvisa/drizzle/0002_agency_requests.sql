CREATE TABLE `agency_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agency_name` text NOT NULL,
	`contact_name` text NOT NULL,
	`phone` text NOT NULL,
	`city` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agency_requests_email_unique` ON `agency_requests` (`email`);