CREATE TABLE `seen_alarms` (
	`key` text NOT NULL,
	`side` text NOT NULL,
	`seen_at` integer NOT NULL,
	PRIMARY KEY(`key`, `side`)
);
