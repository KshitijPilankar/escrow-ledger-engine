-- Email addresses must match exactly. utf8mb4_unicode_ci ignores accents, so a look-alike address found
-- someone else's account and received their password-reset code.
ALTER TABLE users
  MODIFY COLUMN email VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;

-- Codes live five minutes, so dropping them costs a re-send at most.
DELETE FROM email_otp_tokens;

-- A code now belongs to whoever asked for it: only they can spend its attempts.
ALTER TABLE email_otp_tokens
  MODIFY COLUMN email VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  ADD COLUMN requester VARCHAR(64) NOT NULL,
  ADD COLUMN client_ip VARCHAR(45) NOT NULL,
  ADD KEY ix_otp_purpose_day (purpose, created_at);
