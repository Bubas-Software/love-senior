ALTER TABLE `family_patient_service_rates` ADD `superseded_at` text;
--> statement-breakpoint
CREATE TABLE `family_patient_contract_shifts` (
	`id` text PRIMARY KEY NOT NULL,
	`family_user_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`weekdays` text NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`ends_next_day` integer DEFAULT false NOT NULL,
	`amount_cents` integer NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`superseded_at` text,
	FOREIGN KEY (`family_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `family_patient_contract_shifts_weekdays_check` CHECK (`weekdays` <> '[]'),
	CONSTRAINT `family_patient_contract_shifts_amount_check` CHECK (`amount_cents` > 0 AND `amount_cents` <= 100000000),
	CONSTRAINT `family_patient_contract_shifts_valid_dates_check` CHECK (`valid_to` IS NULL OR `valid_to` >= `valid_from`),
	CONSTRAINT `family_patient_contract_shifts_time_order` CHECK ((`ends_next_day` = 0 AND `end_time` > `start_time`) OR (`ends_next_day` = 1 AND `end_time` <= `start_time`))
);
--> statement-breakpoint
CREATE INDEX `idx_family_patient_contract_shifts_lookup` ON `family_patient_contract_shifts` (`family_user_id`,`patient_id`,`valid_from`,`start_time`,`end_time`);
