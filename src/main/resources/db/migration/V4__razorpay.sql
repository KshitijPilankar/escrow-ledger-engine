-- One row per Razorpay order we ask for. Money only reaches the ledger once a payment is captured.
CREATE TABLE payment_orders (
  id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
  milestone_id          BIGINT NOT NULL,
  client_id             BIGINT NOT NULL,
  idem_key              VARCHAR(64) NOT NULL,
  amount_paise          BIGINT NOT NULL,
  mode                  ENUM('TEST','LIVE') NOT NULL,
  receipt               VARCHAR(40) NOT NULL,
  razorpay_order_id     VARCHAR(64),
  razorpay_payment_id   VARCHAR(64),
  status                ENUM('CREATING','CREATED','FAILED','PAID','REFUND_PENDING','REFUNDED') NOT NULL,
  ledger_transaction_id BIGINT,
  last_error            VARCHAR(255),
  created_at            DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  updated_at            DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
  UNIQUE KEY uq_payment_idem (client_id, idem_key),
  UNIQUE KEY uq_payment_receipt (receipt),
  UNIQUE KEY uq_payment_order (razorpay_order_id),
  UNIQUE KEY uq_payment_payment (razorpay_payment_id),
  KEY ix_payment_milestone (milestone_id, status),
  FOREIGN KEY (milestone_id)          REFERENCES milestones(id),
  FOREIGN KEY (client_id)             REFERENCES users(id),
  FOREIGN KEY (ledger_transaction_id) REFERENCES ledger_transactions(id),
  CONSTRAINT ck_payment_amount CHECK (amount_paise > 0)
) ENGINE=InnoDB;

-- Webhook deliveries already handled, keyed by the x-razorpay-event-id header.
CREATE TABLE razorpay_webhook_events (
  event_id    VARCHAR(64) PRIMARY KEY,
  event_type  VARCHAR(60) NOT NULL,
  received_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) ENGINE=InnoDB;
