CREATE TABLE `client_steps` (
	`client_id` integer PRIMARY KEY NOT NULL,
	`step` text NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
