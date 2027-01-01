CREATE TABLE `client_addresses` (
	`mailbox_id` integer PRIMARY KEY NOT NULL,
	`client_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `client_addresses_client_id_unique` ON `client_addresses` (`client_id`);--> statement-breakpoint
CREATE TABLE `received_emails` (
	`id` text PRIMARY KEY NOT NULL,
	`taken_at` integer NOT NULL
);
