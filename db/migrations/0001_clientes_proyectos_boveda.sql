CREATE TABLE `clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(150) NOT NULL,
	`company` varchar(150),
	`id_type` enum('ruc','cedula','pasaporte','otro'),
	`id_number` varchar(20),
	`email` varchar(190),
	`phone` varchar(30),
	`whatsapp` varchar(30),
	`address` varchar(255),
	`city` varchar(80),
	`country` varchar(80) DEFAULT 'Ecuador',
	`notes` text,
	`status` enum('activo','inactivo') NOT NULL DEFAULT 'activo',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`deleted_at` datetime,
	CONSTRAINT `clients_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`client_id` int NOT NULL,
	`name` varchar(150) NOT NULL,
	`type` enum('web','tienda','app','landing','otro') NOT NULL DEFAULT 'web',
	`status` enum('en_desarrollo','entregado','mantenimiento','pausado') NOT NULL DEFAULT 'en_desarrollo',
	`url` varchar(500),
	`technology` varchar(120),
	`domain` varchar(190),
	`domain_registrar` varchar(120),
	`hosting_provider` varchar(120),
	`domain_renewal_date` date,
	`hosting_renewal_date` date,
	`ssl_expiry_date` date,
	`price` decimal(12,2) NOT NULL DEFAULT '0.00',
	`start_date` date,
	`delivered_at` date,
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`deleted_at` datetime,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(40) NOT NULL,
	`color` varchar(7) NOT NULL DEFAULT '#2FA6F2',
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `tags_name_uq` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `vault_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(150) NOT NULL,
	`type` enum('hpanel','cpanel','wordpress','ftp','sftp','database','registrar','email','social','api_key','payment_gateway','otro') NOT NULL,
	`client_id` int,
	`project_id` int,
	`url` varchar(500),
	`username` varchar(190),
	`secret_enc` text NOT NULL,
	`notes_enc` text,
	`assistant_visible` boolean NOT NULL DEFAULT false,
	`last_revealed_at` datetime,
	`created_by` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `vault_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vault_entry_tags` (
	`entry_id` int NOT NULL,
	`tag_id` int NOT NULL,
	CONSTRAINT `vault_entry_tags_entry_id_tag_id_pk` PRIMARY KEY(`entry_id`,`tag_id`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD CONSTRAINT `projects_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vault_entry_tags` ADD CONSTRAINT `vault_entry_tags_entry_id_vault_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `vault_entries`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vault_entry_tags` ADD CONSTRAINT `vault_entry_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `clients_name_idx` ON `clients` (`name`);--> statement-breakpoint
CREATE INDEX `clients_id_number_idx` ON `clients` (`id_number`);--> statement-breakpoint
CREATE INDEX `projects_client_idx` ON `projects` (`client_id`);--> statement-breakpoint
CREATE INDEX `projects_domain_renewal_idx` ON `projects` (`domain_renewal_date`);--> statement-breakpoint
CREATE INDEX `projects_hosting_renewal_idx` ON `projects` (`hosting_renewal_date`);--> statement-breakpoint
CREATE INDEX `vault_client_idx` ON `vault_entries` (`client_id`);--> statement-breakpoint
CREATE INDEX `vault_project_idx` ON `vault_entries` (`project_id`);--> statement-breakpoint
CREATE INDEX `vault_title_idx` ON `vault_entries` (`title`);