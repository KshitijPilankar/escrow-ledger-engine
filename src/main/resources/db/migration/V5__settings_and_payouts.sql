-- Money can now leave a wallet: a PAYOUT moves it to a single SETTLEMENT account
-- (the outside world). It belongs to no milestone.
ALTER TABLE accounts MODIFY type ENUM('EXTERNAL','WALLET','ESCROW','SETTLEMENT') NOT NULL;
ALTER TABLE accounts
  DROP CHECK ck_account_owner,
  ADD COLUMN settlement_one TINYINT GENERATED ALWAYS AS (IF(type = 'SETTLEMENT', 1, NULL)) VIRTUAL,
  ADD UNIQUE KEY uq_settlement (settlement_one);
ALTER TABLE accounts ADD CONSTRAINT ck_account_owner CHECK (
  (type IN ('EXTERNAL','SETTLEMENT') AND user_id IS NULL AND milestone_id IS NULL) OR
  (type = 'WALLET' AND user_id IS NOT NULL AND milestone_id IS NULL) OR
  (type = 'ESCROW' AND user_id IS NULL     AND milestone_id IS NOT NULL));
INSERT INTO accounts (type) VALUES ('SETTLEMENT');

ALTER TABLE ledger_transactions MODIFY type ENUM('FUND','RELEASE','REFUND','PAYOUT') NOT NULL;
ALTER TABLE ledger_transactions MODIFY milestone_id BIGINT NULL;
ALTER TABLE ledger_transactions ADD CONSTRAINT ck_ledger_milestone CHECK ((type = 'PAYOUT') = (milestone_id IS NULL));

-- One row per user, created on the first save.
CREATE TABLE user_settings (
  user_id                     BIGINT PRIMARY KEY,
  display_name                VARCHAR(80),
  phone                       VARCHAR(10),
  company                     VARCHAR(80),
  billing_name                VARCHAR(120),
  pan                         VARCHAR(10),
  gstin                       VARCHAR(15),
  billing_address             VARCHAR(160),
  state                       VARCHAR(60),
  city                        VARCHAR(60),
  pincode                     VARCHAR(6),
  payout_method               ENUM('UPI','BANK') NOT NULL DEFAULT 'UPI',
  upi_id                      VARCHAR(100),
  bank_account_holder         VARCHAR(120),
  bank_name                   VARCHAR(80),
  bank_account_last4          CHAR(4),
  -- AES-256-GCM: 12-byte IV, ciphertext, 16-byte tag. The number is never stored in plain text.
  bank_account_encrypted      VARBINARY(64),
  bank_ifsc                   VARCHAR(11),
  payout_threshold_paise      BIGINT NOT NULL DEFAULT 50000,
  default_review_window_hours INT NOT NULL DEFAULT 72,
  notify_email                BOOLEAN NOT NULL DEFAULT TRUE,
  notify_in_app               BOOLEAN NOT NULL DEFAULT TRUE,
  notify_whatsapp             BOOLEAN NOT NULL DEFAULT FALSE,
  notify_funded               BOOLEAN NOT NULL DEFAULT TRUE,
  notify_submitted            BOOLEAN NOT NULL DEFAULT TRUE,
  notify_released             BOOLEAN NOT NULL DEFAULT TRUE,
  notify_dispute              BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at                  DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_settings_threshold CHECK (payout_threshold_paise >= 0),
  CONSTRAINT ck_settings_window CHECK (default_review_window_hours > 0)
) ENGINE=InnoDB;

CREATE TABLE payout_requests (
  id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id               BIGINT NOT NULL,
  amount_paise          BIGINT NOT NULL,
  payout_method         ENUM('UPI','BANK') NOT NULL,
  destination_summary   VARCHAR(120) NOT NULL,
  status                ENUM('PROCESSING','COMPLETED','FAILED') NOT NULL,
  ledger_transaction_id BIGINT,
  idempotency_key       VARCHAR(64) NOT NULL,
  reference_code        VARCHAR(20) NOT NULL,
  created_at            DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  completed_at          DATETIME(6),
  UNIQUE KEY uq_payout_idem (user_id, idempotency_key),
  UNIQUE KEY uq_payout_reference (reference_code),
  UNIQUE KEY uq_payout_ledger (ledger_transaction_id),
  FOREIGN KEY (user_id)               REFERENCES users(id),
  FOREIGN KEY (ledger_transaction_id) REFERENCES ledger_transactions(id),
  CONSTRAINT ck_payout_amount CHECK (amount_paise > 0)
) ENGINE=InnoDB;
