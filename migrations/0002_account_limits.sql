ALTER TABLE `email_tokens` ADD `password_hash` text;--> statement-breakpoint
ALTER TABLE `users` ADD `record_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `record_bytes` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Count tombstones and the UTF-8 bytes of each stored record, including its text keys and fixed fields.
UPDATE users SET (record_count, record_bytes) = (
  SELECT count(*), coalesce(sum(length(CAST(id AS BLOB)) + length(CAST(kind AS BLOB)) + length(CAST(data AS BLOB)) + 64), 0)
  FROM records WHERE user_id = users.id
);
--> statement-breakpoint
-- A failed row aborts the whole D1 batch, including the change to the user's sync cursor.
CREATE TRIGGER records_usage_insert AFTER INSERT ON records
BEGIN
  UPDATE users SET
    record_count = record_count + 1,
    record_bytes = record_bytes + length(CAST(NEW.id AS BLOB)) + length(CAST(NEW.kind AS BLOB)) + length(CAST(NEW.data AS BLOB)) + 64
  WHERE id = NEW.user_id;
  SELECT RAISE(ABORT, 'fit_account_storage_limit') FROM users
    WHERE id = NEW.user_id AND (record_count > 25000 OR record_bytes > 16777216);
END;
--> statement-breakpoint
CREATE TRIGGER records_usage_update AFTER UPDATE OF kind, data ON records
WHEN length(CAST(NEW.kind AS BLOB)) + length(CAST(NEW.data AS BLOB)) != length(CAST(OLD.kind AS BLOB)) + length(CAST(OLD.data AS BLOB))
BEGIN
  UPDATE users SET record_bytes = record_bytes
    + length(CAST(NEW.kind AS BLOB)) + length(CAST(NEW.data AS BLOB))
    - length(CAST(OLD.kind AS BLOB)) - length(CAST(OLD.data AS BLOB))
  WHERE id = NEW.user_id;
  SELECT RAISE(ABORT, 'fit_account_storage_limit') FROM users
    WHERE id = NEW.user_id AND record_bytes > 16777216
      AND length(CAST(NEW.kind AS BLOB)) + length(CAST(NEW.data AS BLOB)) > length(CAST(OLD.kind AS BLOB)) + length(CAST(OLD.data AS BLOB));
END;
--> statement-breakpoint
CREATE TRIGGER records_usage_delete AFTER DELETE ON records
BEGIN
  UPDATE users SET
    record_count = record_count - 1,
    record_bytes = record_bytes - length(CAST(OLD.id AS BLOB)) - length(CAST(OLD.kind AS BLOB)) - length(CAST(OLD.data AS BLOB)) - 64
  WHERE id = OLD.user_id;
END;