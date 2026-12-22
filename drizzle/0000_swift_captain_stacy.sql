CREATE TABLE `reservations` (
	`id` text PRIMARY KEY NOT NULL,
	`hotel` text NOT NULL,
	`owner` text NOT NULL,
	`room` text NOT NULL,
	`kind` text NOT NULL,
	`arrival` text NOT NULL,
	`departure` text NOT NULL,
	`people` integer NOT NULL,
	`price` integer NOT NULL,
	`name` text NOT NULL,
	`pin` text NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL,
	`mutation` text NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `calendar` ON `reservations` (`owner`,`room`,`status`,`arrival`,`departure`);--> statement-breakpoint
CREATE UNIQUE INDEX `retry` ON `reservations` (`owner`,`mutation`);--> statement-breakpoint
CREATE TABLE `calls` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`hotel` text NOT NULL,
	`mode` text NOT NULL,
	`started` integer NOT NULL,
	`updated` integer NOT NULL,
	`ended` integer,
	`state` text NOT NULL,
	`rev` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `by_visitor` ON `calls` (`owner`,`hotel`,`started`);--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`hotel` text NOT NULL,
	`room` text NOT NULL,
	`summary` text NOT NULL,
	`priority` text NOT NULL,
	`department` text NOT NULL,
	`status` text NOT NULL,
	`time` integer NOT NULL,
	`call` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `service` ON `requests` (`owner`,`hotel`,`time`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`hotel` text NOT NULL,
	`kind` text NOT NULL,
	`number` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `turns` (
	`id` text PRIMARY KEY NOT NULL,
	`call` text NOT NULL,
	`guest` text NOT NULL,
	`response` text NOT NULL,
	`tool` text NOT NULL,
	`ms` integer NOT NULL,
	`time` integer NOT NULL,
	`audio` integer,
	`interruption` integer
);
--> statement-breakpoint
CREATE INDEX `by_call` ON `turns` (`call`,`time`);