-- One-time codes sent by email. Only the BCrypt hash of a code is stored.
CREATE TABLE email_otp_tokens (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  email      VARCHAR(254) NOT NULL,
  purpose    ENUM('LOGIN','PASSWORD_RESET','REGISTER') NOT NULL,
  otp_hash   VARCHAR(100) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  -- Set when the code is used, replaced by a newer one, or cancelled by a password change.
  used_at    DATETIME(6),
  created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  KEY ix_otp_lookup (email, purpose, created_at)
) ENGINE=InnoDB;
