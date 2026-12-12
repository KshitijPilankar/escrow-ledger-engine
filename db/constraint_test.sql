-- Run on an EMPTY database after schema.sql, with `mysql --force` so that
-- execution continues past the statements that are meant to fail.
INSERT INTO users (id,email,password_hash,full_name,role) VALUES
 (1,'client@example.test','x','Test Client','CLIENT'),
 (2,'dev@example.test','x','Test Freelancer','FREELANCER');
INSERT INTO contracts (id,client_id,freelancer_id,title) VALUES (1,1,2,'Demo');
INSERT INTO milestones (id,contract_id,seq,title,amount_paise,due_at)
 VALUES (1,1,1,'M1',50000,UTC_TIMESTAMP(6));
INSERT INTO accounts (id,type,user_id) VALUES (10,'WALLET',2);
INSERT INTO accounts (id,type,milestone_id) VALUES (20,'ESCROW',1);

-- Happy path: fund, then release.
START TRANSACTION;
INSERT INTO ledger_transactions (id,type,milestone_id,actor_id) VALUES (1,'FUND',1,1);
INSERT INTO ledger_entries VALUES (1,1,-50000),(1,20,50000);
UPDATE accounts SET balance_paise = balance_paise - 50000 WHERE type='EXTERNAL';
UPDATE accounts SET balance_paise = balance_paise + 50000 WHERE id=20;
COMMIT;
START TRANSACTION;
INSERT INTO ledger_transactions (id,type,milestone_id,actor_id) VALUES (2,'RELEASE',1,1);
INSERT INTO ledger_entries VALUES (2,20,-50000),(2,10,50000);
UPDATE accounts SET balance_paise = balance_paise - 50000 WHERE id=20;
UPDATE accounts SET balance_paise = balance_paise + 50000 WHERE id=10;
COMMIT;

SELECT 'EXPECT FAIL: fund twice' AS test;
INSERT INTO ledger_transactions (type,milestone_id) VALUES ('FUND',1);
SELECT 'EXPECT FAIL: refund after release' AS test;
INSERT INTO ledger_transactions (type,milestone_id) VALUES ('REFUND',1);
SELECT 'EXPECT FAIL: overdraw escrow' AS test;
UPDATE accounts SET balance_paise = balance_paise - 1 WHERE id=20;
SELECT 'EXPECT FAIL: edit ledger' AS test;
UPDATE ledger_entries SET amount_paise = 1 WHERE transaction_id=1 AND account_id=20;
SELECT 'EXPECT FAIL: delete ledger' AS test;
DELETE FROM ledger_entries WHERE transaction_id=1;
SELECT 'EXPECT FAIL: second gateway account' AS test;
INSERT INTO accounts (type) VALUES ('EXTERNAL');
SELECT 'EXPECT FAIL: client is also freelancer' AS test;
INSERT INTO contracts (client_id,freelancer_id,title) VALUES (1,1,'Bad');
SELECT 'EXPECT FAIL: submitted without review deadline' AS test;
UPDATE milestones SET status='SUBMITTED' WHERE id=1;
INSERT INTO disputes (milestone_id,opened_by,reason) VALUES (1,1,'first');
SELECT 'EXPECT FAIL: two open disputes' AS test;
INSERT INTO disputes (milestone_id,opened_by,reason) VALUES (1,2,'second');

-- Invariants: each query must return 0.
SELECT 'unbalanced_transactions' AS check_name, COUNT(*) AS bad_rows FROM (
  SELECT transaction_id FROM ledger_entries GROUP BY transaction_id HAVING SUM(amount_paise) <> 0) t;
SELECT 'balance_drift' AS check_name, COUNT(*) AS bad_rows FROM (
  SELECT a.id FROM accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id
  GROUP BY a.id, a.balance_paise HAVING a.balance_paise <> COALESCE(SUM(e.amount_paise),0)) t;
