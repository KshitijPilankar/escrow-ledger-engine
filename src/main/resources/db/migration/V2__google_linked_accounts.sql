-- When the account first signed in with Google. NULL means never.
ALTER TABLE users ADD COLUMN google_linked_at DATETIME(6) NULL;
