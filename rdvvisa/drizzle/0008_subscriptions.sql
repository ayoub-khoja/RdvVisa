CREATE TABLE `plan_prices` (
	`id` integer PRIMARY KEY NOT NULL,
	`monthly` integer NOT NULL,
	`yearly_discount` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`agency_id` integer PRIMARY KEY NOT NULL,
	`plan` text NOT NULL,
	FOREIGN KEY (`agency_id`) REFERENCES `agencies`(`id`) ON UPDATE no action ON DELETE cascade
);
