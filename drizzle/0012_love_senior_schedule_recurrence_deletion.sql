ALTER TABLE `caregiver_schedule_entries` ADD `recurrence_series_id` text;--> statement-breakpoint
CREATE INDEX `idx_schedule_recurrence_series` ON `caregiver_schedule_entries` (`recurrence_series_id`);--> statement-breakpoint
