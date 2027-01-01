-- L'ancienne table mail_settings (boîte centrale) n'est plus utilisée. Elle reste en place : une version précédente du site peut encore tourner.
CREATE TABLE `mailbox_access` (
	`mailbox_id` integer PRIMARY KEY NOT NULL,
	`host` text NOT NULL,
	`port` integer NOT NULL,
	`password_encrypted` text NOT NULL,
	`positions` text NOT NULL,
	`last_read_at` integer,
	`last_error` text,
	`refused` integer DEFAULT false NOT NULL,
	`failed_since` integer,
	`next_read_at` integer NOT NULL,
	`locked_until` integer,
	FOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade
);
