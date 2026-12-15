CREATE TABLE `notification_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source_key` varchar(120) NOT NULL,
	`threshold` varchar(10) NOT NULL,
	`sent_at` datetime NOT NULL,
	CONSTRAINT `notification_log_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_source_threshold_uq` UNIQUE(`source_key`,`threshold`)
);
--> statement-breakpoint
CREATE TABLE `reminder_dismissals` (
	`source_key` varchar(120) NOT NULL,
	`user_id` int,
	`dismissed_at` datetime NOT NULL,
	CONSTRAINT `reminder_dismissals_source_key` PRIMARY KEY(`source_key`)
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(200) NOT NULL,
	`due_date` date NOT NULL,
	`type` enum('dominio','hosting','ssl','licencia','cobro','gasto','otro') NOT NULL DEFAULT 'otro',
	`client_id` int,
	`project_id` int,
	`notes` text,
	`status` enum('pendiente','hecho','descartado') NOT NULL DEFAULT 'pendiente',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `reminders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `reminder_dismissals` ADD CONSTRAINT `reminder_dismissals_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `reminders_due_idx` ON `reminders` (`status`,`due_date`);