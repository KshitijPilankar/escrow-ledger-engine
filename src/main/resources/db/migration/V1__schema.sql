-- Milestone escrow: MySQL 8.x schema.
-- Money is BIGINT paise (INR only). Every DATETIME is UTC.

CREATE TABLE users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  role          ENUM('CLIENT','FREELANCER','ARBITRATOR','ADMIN') NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) ENGINE=InnoDB;

CREATE TABLE contracts (
  id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
  client_id           BIGINT NOT NULL,
  freelancer_id       BIGINT NOT NULL,
  title               VARCHAR(160) NOT NULL,
  status              ENUM('DRAFT','ACTIVE','COMPLETED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  review_window_hours INT NOT NULL DEFAULT 72,
  version             INT NOT NULL DEFAULT 0,
  created_at          DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  FOREIGN KEY (client_id)     REFERENCES users(id),
  FOREIGN KEY (freelancer_id) REFERENCES users(id),
  CONSTRAINT ck_contract_parties CHECK (client_id <> freelancer_id),
  CONSTRAINT ck_contract_window  CHECK (review_window_hours > 0)
) ENGINE=InnoDB;

CREATE TABLE milestones (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  contract_id     BIGINT NOT NULL,
  seq             INT NOT NULL,
  title           VARCHAR(160) NOT NULL,
  description     TEXT,
  amount_paise    BIGINT NOT NULL,
  status          ENUM('PENDING_FUNDING','FUNDED','SUBMITTED','DISPUTED',
                       'RELEASED','REFUNDED','CANCELLED') NOT NULL DEFAULT 'PENDING_FUNDING',
  due_at          DATETIME(6) NOT NULL,
  review_deadline DATETIME(6),
  revision_count  INT NOT NULL DEFAULT 0,
  version         INT NOT NULL DEFAULT 0,
  created_at      DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  UNIQUE KEY uq_milestone_seq (contract_id, seq),
  KEY ix_auto_release (status, review_deadline),
  FOREIGN KEY (contract_id) REFERENCES contracts(id),
  CONSTRAINT ck_milestone_amount CHECK (amount_paise > 0),
  CONSTRAINT ck_milestone_review CHECK (status <> 'SUBMITTED' OR review_deadline IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE deliverables (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  milestone_id BIGINT NOT NULL,
  uploaded_by  BIGINT NOT NULL,
  file_name    VARCHAR(255) NOT NULL,
  content_type VARCHAR(100) NOT NULL,
  size_bytes   INT NOT NULL,
  sha256       BINARY(32) NOT NULL,
  content      MEDIUMBLOB NOT NULL,
  uploaded_at  DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  FOREIGN KEY (milestone_id) REFERENCES milestones(id),
  FOREIGN KEY (uploaded_by)  REFERENCES users(id),
  CONSTRAINT ck_deliverable_size CHECK (size_bytes BETWEEN 1 AND 10485760)
) ENGINE=InnoDB;

CREATE TABLE disputes (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  milestone_id BIGINT NOT NULL,
  opened_by    BIGINT NOT NULL,
  reason       TEXT NOT NULL,
  status       ENUM('OPEN','RESOLVED') NOT NULL DEFAULT 'OPEN',
  resolution   ENUM('RELEASE','REFUND'),
  resolved_by  BIGINT,
  notes        TEXT,
  opened_at    DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  resolved_at  DATETIME(6),
  -- At most one OPEN dispute per milestone (NULLs do not collide).
  open_milestone_id BIGINT GENERATED ALWAYS AS (IF(status = 'OPEN', milestone_id, NULL)) VIRTUAL,
  UNIQUE KEY uq_one_open_dispute (open_milestone_id),
  FOREIGN KEY (milestone_id) REFERENCES milestones(id),
  FOREIGN KEY (opened_by)    REFERENCES users(id),
  FOREIGN KEY (resolved_by)  REFERENCES users(id)
) ENGINE=InnoDB;

-- EXTERNAL = simulated payment gateway, WALLET = one per user, ESCROW = one per milestone.
CREATE TABLE accounts (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  type          ENUM('EXTERNAL','WALLET','ESCROW') NOT NULL,
  user_id       BIGINT,
  milestone_id  BIGINT,
  balance_paise BIGINT NOT NULL DEFAULT 0,
  external_one  TINYINT GENERATED ALWAYS AS (IF(type = 'EXTERNAL', 1, NULL)) VIRTUAL,
  UNIQUE KEY uq_wallet (user_id),
  UNIQUE KEY uq_escrow (milestone_id),
  UNIQUE KEY uq_external (external_one),
  FOREIGN KEY (user_id)      REFERENCES users(id),
  FOREIGN KEY (milestone_id) REFERENCES milestones(id),
  CONSTRAINT ck_account_owner CHECK (
    (type = 'EXTERNAL' AND user_id IS NULL     AND milestone_id IS NULL) OR
    (type = 'WALLET'   AND user_id IS NOT NULL AND milestone_id IS NULL) OR
    (type = 'ESCROW'   AND user_id IS NULL     AND milestone_id IS NOT NULL)),
  -- Only the gateway account may go negative.
  CONSTRAINT ck_account_balance CHECK (type = 'EXTERNAL' OR balance_paise >= 0)
) ENGINE=InnoDB;

CREATE TABLE ledger_transactions (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  type         ENUM('FUND','RELEASE','REFUND') NOT NULL,
  milestone_id BIGINT NOT NULL,
  actor_id     BIGINT,  -- NULL = scheduler
  created_at   DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  -- A milestone is funded once and settled once: RELEASE and REFUND share this slot.
  settled_milestone_id BIGINT GENERATED ALWAYS AS
    (IF(type IN ('RELEASE','REFUND'), milestone_id, NULL)) VIRTUAL,
  UNIQUE KEY uq_once_per_type (milestone_id, type),
  UNIQUE KEY uq_one_settlement (settled_milestone_id),
  FOREIGN KEY (milestone_id) REFERENCES milestones(id),
  FOREIGN KEY (actor_id)     REFERENCES users(id)
) ENGINE=InnoDB;

-- Signed amounts; the entries of one transaction sum to zero.
CREATE TABLE ledger_entries (
  transaction_id BIGINT NOT NULL,
  account_id     BIGINT NOT NULL,
  amount_paise   BIGINT NOT NULL,
  PRIMARY KEY (transaction_id, account_id),
  KEY ix_entries_account (account_id),
  FOREIGN KEY (transaction_id) REFERENCES ledger_transactions(id),
  FOREIGN KEY (account_id)     REFERENCES accounts(id),
  CONSTRAINT ck_entry_nonzero CHECK (amount_paise <> 0)
) ENGINE=InnoDB;

-- Written in the same database transaction as the operation it protects.
CREATE TABLE idempotency_keys (
  user_id       BIGINT NOT NULL,
  idem_key      VARCHAR(64) NOT NULL,
  request_hash  BINARY(32) NOT NULL,
  response_code SMALLINT,
  response_body JSON,
  created_at    DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  PRIMARY KEY (user_id, idem_key),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE audit_log (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_id    BIGINT,  -- NULL = scheduler
  action      VARCHAR(40) NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id   BIGINT NOT NULL,
  from_status VARCHAR(20),
  to_status   VARCHAR(20),
  created_at  DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  KEY ix_audit_entity (entity_type, entity_id),
  FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- Append-only history. TRUNCATE and DROP skip triggers, so the application's
-- database user must not be granted DROP.
CREATE TRIGGER ledger_tx_no_update BEFORE UPDATE ON ledger_transactions
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ledger is append-only';
CREATE TRIGGER ledger_tx_no_delete BEFORE DELETE ON ledger_transactions
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ledger is append-only';
CREATE TRIGGER ledger_entry_no_update BEFORE UPDATE ON ledger_entries
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ledger is append-only';
CREATE TRIGGER ledger_entry_no_delete BEFORE DELETE ON ledger_entries
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ledger is append-only';
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit log is append-only';
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit log is append-only';

INSERT INTO accounts (type) VALUES ('EXTERNAL');
