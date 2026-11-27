CREATE TABLE `user_access_roles` (
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`granted_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	PRIMARY KEY(`user_id`, `role`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`granted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "user_access_roles_role_check" CHECK("user_access_roles"."role" IN ('admin','coordenador_operacional','familia','cuidador'))
);
--> statement-breakpoint
CREATE INDEX `user_access_roles_active_idx` ON `user_access_roles` (`user_id`,`active`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`phone` text,
	`session_version` integer DEFAULT 1 NOT NULL,
	`deleted_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "users_role_check" CHECK("__new_users"."role" IN ('admin','coordenador_operacional','familia','cuidador'))
);
--> statement-breakpoint
INSERT INTO `__new_users`("id", "name", "email", "password_hash", "role", "phone", "session_version", "deleted_at", "created_at") SELECT "id", "name", "email", "password_hash", "role", "phone", "session_version", "deleted_at", "created_at" FROM `users`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
--> statement-breakpoint
-- Backfill one default access role for every existing D1 account. The users.role
-- value remains the primary role and no identity or operational row is rewritten.
INSERT INTO `user_access_roles` (`user_id`, `role`, `active`, `is_default`)
SELECT `id`, `role`, CASE WHEN `deleted_at` IS NULL THEN 1 ELSE 0 END, 1
FROM `users`
ON CONFLICT (`user_id`, `role`) DO NOTHING;
