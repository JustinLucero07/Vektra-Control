-- ═══════════════════════════════════════════════════════════════════
--  Vektra Control · Esquema completo de la base de datos (MySQL 8 / MariaDB 10.6+)
--  Generado: 2026-12-15 · 4 migraciones
--
--  Cómo usarlo en Hostinger:
--   hPanel → Bases de datos → phpMyAdmin → selecciona tu base → Importar → este archivo.
--  (No es obligatorio: con AUTO_MIGRATE=true la app crea las tablas sola al arrancar.)
-- ═══════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ─── Migración 0000_auth ───────────────────────────────────────
CREATE TABLE `audit_logs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`user_id` int,
	`action` varchar(64) NOT NULL,
	`entity_type` varchar(40),
	`entity_id` int,
	`ip` varchar(45),
	`user_agent` varchar(255),
	`metadata` json,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);

CREATE TABLE `backup_codes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`code_hash` varchar(100) NOT NULL,
	`used_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `backup_codes_id` PRIMARY KEY(`id`)
);

CREATE TABLE `login_attempts` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`email` varchar(190) NOT NULL,
	`ip` varchar(45),
	`success` boolean NOT NULL,
	`stage` enum('password','mfa') NOT NULL DEFAULT 'password',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `login_attempts_id` PRIMARY KEY(`id`)
);

CREATE TABLE `sessions` (
	`id` char(64) NOT NULL,
	`user_id` int NOT NULL,
	`mfa_verified` boolean NOT NULL DEFAULT false,
	`csrf_token` char(64) NOT NULL,
	`reauth_at` datetime,
	`ip` varchar(45),
	`user_agent` varchar(255),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`last_activity_at` datetime NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);

CREATE TABLE `settings` (
	`key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `settings_key` PRIMARY KEY(`key`)
);

CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(190) NOT NULL,
	`name` varchar(120) NOT NULL,
	`password_hash` varchar(100) NOT NULL,
	`role` enum('admin','assistant') NOT NULL DEFAULT 'admin',
	`totp_secret_enc` text,
	`totp_pending_enc` text,
	`totp_enabled` boolean NOT NULL DEFAULT false,
	`totp_last_step` bigint,
	`is_active` boolean NOT NULL DEFAULT true,
	`password_changed_at` datetime,
	`last_login_at` datetime,
	`last_login_ip` varchar(45),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_uq` UNIQUE(`email`)
);

ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `backup_codes` ADD CONSTRAINT `backup_codes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;

ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;

CREATE INDEX `audit_created_idx` ON `audit_logs` (`created_at`);

CREATE INDEX `audit_entity_idx` ON `audit_logs` (`entity_type`,`entity_id`);

CREATE INDEX `audit_user_idx` ON `audit_logs` (`user_id`);

CREATE INDEX `audit_action_idx` ON `audit_logs` (`action`);

CREATE INDEX `backup_codes_user_idx` ON `backup_codes` (`user_id`);

CREATE INDEX `login_attempts_email_idx` ON `login_attempts` (`email`,`created_at`);

CREATE INDEX `login_attempts_ip_idx` ON `login_attempts` (`ip`,`created_at`);

CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);

CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);

-- ─── Migración 0001_clientes_proyectos_boveda ───────────────────────────────────────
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

CREATE TABLE `tags` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(40) NOT NULL,
	`color` varchar(7) NOT NULL DEFAULT '#2FA6F2',
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `tags_name_uq` UNIQUE(`name`)
);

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

CREATE TABLE `vault_entry_tags` (
	`entry_id` int NOT NULL,
	`tag_id` int NOT NULL,
	CONSTRAINT `vault_entry_tags_entry_id_tag_id_pk` PRIMARY KEY(`entry_id`,`tag_id`)
);

ALTER TABLE `projects` ADD CONSTRAINT `projects_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `vault_entries` ADD CONSTRAINT `vault_entries_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `vault_entry_tags` ADD CONSTRAINT `vault_entry_tags_entry_id_vault_entries_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `vault_entries`(`id`) ON DELETE cascade ON UPDATE no action;

ALTER TABLE `vault_entry_tags` ADD CONSTRAINT `vault_entry_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE no action;

CREATE INDEX `clients_name_idx` ON `clients` (`name`);

CREATE INDEX `clients_id_number_idx` ON `clients` (`id_number`);

CREATE INDEX `projects_client_idx` ON `projects` (`client_id`);

CREATE INDEX `projects_domain_renewal_idx` ON `projects` (`domain_renewal_date`);

CREATE INDEX `projects_hosting_renewal_idx` ON `projects` (`hosting_renewal_date`);

CREATE INDEX `vault_client_idx` ON `vault_entries` (`client_id`);

CREATE INDEX `vault_project_idx` ON `vault_entries` (`project_id`);

CREATE INDEX `vault_title_idx` ON `vault_entries` (`title`);

-- ─── Migración 0002_cobros_gastos_apps ───────────────────────────────────────
CREATE TABLE `apps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`description` text,
	`version` varchar(30),
	`price` decimal(12,2) NOT NULL DEFAULT '0.00',
	`demo_url` varchar(500),
	`repo_url` varchar(500),
	`status` enum('activa','beta','descontinuada') NOT NULL DEFAULT 'activa',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`deleted_at` datetime,
	CONSTRAINT `apps_id` PRIMARY KEY(`id`),
	CONSTRAINT `apps_slug_uq` UNIQUE(`slug`)
);

CREATE TABLE `expense_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(60) NOT NULL,
	`color` varchar(7) NOT NULL DEFAULT '#2FA6F2',
	CONSTRAINT `expense_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `expense_categories_name_uq` UNIQUE(`name`)
);

CREATE TABLE `expenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category_id` int NOT NULL,
	`description` varchar(255) NOT NULL,
	`vendor` varchar(120),
	`amount` decimal(12,2) NOT NULL,
	`currency` char(3) NOT NULL DEFAULT 'USD',
	`date` date NOT NULL,
	`payment_method` enum('transferencia','efectivo','paypal','tarjeta','otros'),
	`is_recurring` boolean NOT NULL DEFAULT false,
	`frequency` enum('mensual','anual'),
	`next_date` date,
	`parent_id` int,
	`client_id` int,
	`project_id` int,
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `expenses_id` PRIMARY KEY(`id`)
);

CREATE TABLE `invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`number` varchar(20) NOT NULL,
	`client_id` int NOT NULL,
	`project_id` int,
	`concept` varchar(255) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`currency` char(3) NOT NULL DEFAULT 'USD',
	`issue_date` date NOT NULL,
	`due_date` date NOT NULL,
	`status` enum('pendiente','parcial','pagado','vencido','anulado') NOT NULL DEFAULT 'pendiente',
	`amount_paid` decimal(12,2) NOT NULL DEFAULT '0.00',
	`recurring_charge_id` int,
	`period` char(7),
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `invoices_number_uq` UNIQUE(`number`),
	CONSTRAINT `invoices_recurring_period_uq` UNIQUE(`recurring_charge_id`,`period`)
);

CREATE TABLE `licenses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`app_id` int NOT NULL,
	`client_id` int NOT NULL,
	`license_key` varchar(64) NOT NULL,
	`sold_at` date NOT NULL,
	`price` decimal(12,2) NOT NULL DEFAULT '0.00',
	`status` enum('activa','suspendida','revocada','vencida') NOT NULL DEFAULT 'activa',
	`expires_at` date,
	`invoice_id` int,
	`notes` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `licenses_id` PRIMARY KEY(`id`),
	CONSTRAINT `licenses_key_uq` UNIQUE(`license_key`)
);

CREATE TABLE `payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoice_id` int NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`paid_at` date NOT NULL,
	`method` enum('transferencia','efectivo','paypal','tarjeta','otros') NOT NULL,
	`reference` varchar(120),
	`notes` text,
	`created_by` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `payments_id` PRIMARY KEY(`id`)
);

CREATE TABLE `recurring_charges` (
	`id` int AUTO_INCREMENT NOT NULL,
	`client_id` int NOT NULL,
	`project_id` int,
	`concept` varchar(255) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`currency` char(3) NOT NULL DEFAULT 'USD',
	`day_of_month` tinyint NOT NULL DEFAULT 1,
	`due_days` tinyint NOT NULL DEFAULT 5,
	`start_date` date NOT NULL,
	`end_date` date,
	`is_active` boolean NOT NULL DEFAULT true,
	`last_generated_period` char(7),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `recurring_charges_id` PRIMARY KEY(`id`)
);

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_category_id_expense_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_parent_id_expenses_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `expenses`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `invoices` ADD CONSTRAINT `invoices_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `invoices` ADD CONSTRAINT `invoices_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `invoices` ADD CONSTRAINT `invoices_recurring_charge_id_recurring_charges_id_fk` FOREIGN KEY (`recurring_charge_id`) REFERENCES `recurring_charges`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `licenses` ADD CONSTRAINT `licenses_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `licenses` ADD CONSTRAINT `licenses_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `licenses` ADD CONSTRAINT `licenses_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `payments` ADD CONSTRAINT `payments_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE cascade ON UPDATE no action;

ALTER TABLE `payments` ADD CONSTRAINT `payments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `recurring_charges` ADD CONSTRAINT `recurring_charges_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;

ALTER TABLE `recurring_charges` ADD CONSTRAINT `recurring_charges_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;

CREATE INDEX `expenses_date_idx` ON `expenses` (`date`);

CREATE INDEX `expenses_category_idx` ON `expenses` (`category_id`);

CREATE INDEX `expenses_next_idx` ON `expenses` (`is_recurring`,`next_date`);

CREATE INDEX `invoices_client_idx` ON `invoices` (`client_id`);

CREATE INDEX `invoices_status_due_idx` ON `invoices` (`status`,`due_date`);

CREATE INDEX `invoices_issue_idx` ON `invoices` (`issue_date`);

CREATE INDEX `licenses_app_idx` ON `licenses` (`app_id`);

CREATE INDEX `licenses_client_idx` ON `licenses` (`client_id`);

CREATE INDEX `licenses_expires_idx` ON `licenses` (`expires_at`);

CREATE INDEX `payments_invoice_idx` ON `payments` (`invoice_id`);

CREATE INDEX `payments_paid_idx` ON `payments` (`paid_at`);

CREATE INDEX `recurring_client_idx` ON `recurring_charges` (`client_id`);

CREATE INDEX `recurring_project_idx` ON `recurring_charges` (`project_id`);

-- ─── Migración 0003_recordatorios ───────────────────────────────────────
CREATE TABLE `notification_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source_key` varchar(120) NOT NULL,
	`threshold` varchar(10) NOT NULL,
	`sent_at` datetime NOT NULL,
	CONSTRAINT `notification_log_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_source_threshold_uq` UNIQUE(`source_key`,`threshold`)
);

CREATE TABLE `reminder_dismissals` (
	`source_key` varchar(120) NOT NULL,
	`user_id` int,
	`dismissed_at` datetime NOT NULL,
	CONSTRAINT `reminder_dismissals_source_key` PRIMARY KEY(`source_key`)
);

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

ALTER TABLE `reminder_dismissals` ADD CONSTRAINT `reminder_dismissals_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `reminders` ADD CONSTRAINT `reminders_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE set null ON UPDATE no action;

ALTER TABLE `reminders` ADD CONSTRAINT `reminders_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE set null ON UPDATE no action;

CREATE INDEX `reminders_due_idx` ON `reminders` (`status`,`due_date`);

-- ─── Datos iniciales: categorías de gastos ───────────────────────
INSERT IGNORE INTO `expense_categories` (`name`, `color`) VALUES
  ('Hosting', '#2FA6F2'), ('Dominios', '#22E1E6'), ('Licencias', '#7E6BE6'), ('Suscripciones', '#1C68F1'),
  ('Publicidad', '#F5B544'), ('Herramientas', '#2DD4A3'), ('Otros', '#8691A5');

-- ─── Registro de migraciones (para que la app sepa que ya están aplicadas) ───
CREATE TABLE IF NOT EXISTS `__migrations` (
  `id` serial PRIMARY KEY,
  `hash` text NOT NULL,
  `created_at` bigint
);
INSERT INTO `__migrations` (`hash`, `created_at`) VALUES
  ('901d227b6ea69c5131d2a7387f0ddd5586c0830873024090be503980b238c372', 1797267755463),
  ('9fe1a10ad35ff227ad6232607b459c369f208b676c8c05b421ddd787da78f0dd', 1797268832478),
  ('aaeedbb7721c50bc508bfc7879660bbe28aead280da591b284ef1c32b862ba46', 1797269030465),
  ('61fde6a34263ddef32b49767a9c3e40c7d45e502b2b9e484ad9199054b120710', 1797294904582);

SET FOREIGN_KEY_CHECKS = 1;
