# Milestone Escrow

A freelancer milestone-escrow platform built around a **double-entry ledger**. A client funds each milestone up front; the money sits in escrow until the work is approved, auto-released, reclaimed or arbitrated. The payment gateway is simulated.

Spring Boot 3 · Hibernate + JDBC on one transaction manager · MySQL 8.4 · Jakarta JSP · JUnit 5 stress tests that race real threads against a real database.

---

## The problem

Escrow looks easy until two things happen at once:

- the client clicks **Approve** while the freelancer clicks **Dispute**
- a double click, or a network retry, sends **Fund** twice
- fifty requests approve the same milestone in the same millisecond

A naive "update the status, then move the money" implementation pays twice, pays and refunds, or leaves the books out of balance. This project is built so that **the database, not the application code, is the last line of defence**, and the test suite attacks it to prove that.

| Rule | Where it is enforced |
|---|---|
| Money is an integer number of **paise** (`BIGINT`), INR only | schema |
| Every ledger transaction has two entries that **sum to zero** | `LedgerPoster` + tests |
| Every account balance **equals the sum of its entries** | `ck_account_balance` + tests |
| A milestone is funded once and **settled once** (release *or* refund) | `uq_once_per_type`, `uq_one_settlement` |
| Ledger and audit history is **append-only** | `BEFORE UPDATE/DELETE` triggers |
| A retried request never repeats its effect | `idempotency_keys` primary key |

---

## Architecture

```mermaid
flowchart TB
  subgraph Client
    JSP["JSP pages + tokens.css + Tailwind"]
    REST["REST /api (JSON)"]
  end
  JSP --> C
  REST --> C
  C["Controllers<br/>authenticate, validate, route"]
  C --> S["Services<br/>ownership rules, state changes"]
  SCH["AutoReleaseJob (scheduler)"] --> S
  S --> H["Hibernate repositories<br/>users, contracts"]
  S --> J["JDBC DAOs<br/>milestone status, accounts, ledger, idempotency"]
  H --> DB[("MySQL 8.4")]
  J --> DB
```

**Layers**

- **Spring Boot 3 WAR.** `SpringBootServletInitializer`, Jakarta EE, JSP views under `WEB-INF/views`.
- **Hibernate and pure JDBC share one `JpaTransactionManager`**, so both use the same connection inside a transaction. Contracts and users go through Hibernate. Every money path (`milestones.status`, accounts, ledger, idempotency keys) changes rows through JDBC only, so Hibernate can never hold a stale balance or status.
- **Spring AOP, outer to inner: `DeadlockRetry → Transaction → Audit`.**
  - `DeadlockRetryAspect` retries the whole transaction up to 3 times on MySQL deadlock or lock-wait errors.
  - `@Transactional(READ_COMMITTED)` opens the transaction.
  - `AuditAspect` writes the `audit_log` row **inside** the transaction, so the audit row commits or rolls back with the change it describes.
- **Frontend.** Jakarta JSP shells, a plain-CSS design system in [`tokens.css`](src/main/resources/static/css/tokens.css) (semantic tokens, no raw hex downstream), Tailwind via CDN with a local offline fallback, and small vanilla JS modules. See [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).

```
com.example.escrow
  web/          controllers, JSP routes, JSON error handler
  service/      ContractService, EscrowService, DisputeService, DeliverableService
  domain/       entities, MilestoneStatus, TransitionPolicy
  ledger/       LedgerPoster, AccountDao, MilestoneDao ... (JDBC)
  idempotency/  IdempotencyStore, IdempotentExecutor
  security/     SessionFilter (session + CSRF)
  aop/          DeadlockRetryAspect, AuditAspect
  scheduler/    AutoReleaseJob
  dev/          DemoController, DevDataSeeder (dev profile only)
```

Full spec: [`architecture.md`](architecture.md). Schemas and API: [`gemini.md`](gemini.md). DDL: [`db/schema.sql`](db/schema.sql).

---

## Milestone state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING_FUNDING
  PENDING_FUNDING --> FUNDED: client funds
  PENDING_FUNDING --> CANCELLED: client cancels
  FUNDED --> SUBMITTED: freelancer uploads
  SUBMITTED --> FUNDED: client requests changes
  SUBMITTED --> RELEASED: client approves or window expires
  FUNDED --> REFUNDED: client reclaims (overdue)
  FUNDED --> DISPUTED: either party
  SUBMITTED --> DISPUTED: either party
  DISPUTED --> RELEASED: arbitrator
  DISPUTED --> REFUNDED: arbitrator
```

Approval releases the money in the same transaction, so there is no separate `APPROVED` state.

| Money movement | From | To |
|---|---|---|
| Fund | gateway (`EXTERNAL`) | milestone `ESCROW` |
| Release | milestone `ESCROW` | freelancer `WALLET` |
| Refund | milestone `ESCROW` | client `WALLET` |

Business rules: 72 h review window per contract, then auto-release; at most 2 change requests (each gives a new due date 72 h ahead); the client may reclaim only after `due_at + 48 h`; a dispute is settled by a seeded arbitrator as **all release or all refund**; no fees, no withdrawals, INR only.

---

## Concurrency and financial-integrity guarantees

Every state change is **one database transaction at `READ COMMITTED`**:

1. Insert the idempotency key.
2. Lock in a fixed order: **`contract → milestone → accounts by ascending id`** (`SELECT ... FOR UPDATE`).
3. Re-check status, deadline and ownership **after** locking, using database time (`UTC_TIMESTAMP`).
4. Insert the ledger transaction and its two entries, update balances and status.
5. Write the audit row, store the response, commit.

A single global lock order means two requests can wait on each other but never deadlock on the money path. The retry aspect is a safety net, not the plan.

| Failure | Defence |
|---|---|
| Approve and dispute arrive together | Row lock on the milestone; the loser re-reads the new status and gets `409` |
| Two final milestones settle at once, contract left `ACTIVE` | The **contract** lock is taken first and serialises them, so the second sees the first and completes the contract |
| Release and refund both attempted | `uq_one_settlement`: a virtual generated column (`settled_milestone_id`) with a `UNIQUE` key, so a second settlement row is impossible |
| Funded twice | `uq_once_per_type (milestone_id, type)` |
| Double click or network retry | `idempotency_keys` primary key `(user_id, idem_key)`, stored in the **same** transaction as the money movement |
| Same key, different request | SHA-256 request hash mismatch → `422 IDEMPOTENCY_CONFLICT` |
| Negative escrow or wallet | `ck_account_balance` check constraint |
| History edited or deleted | Append-only `BEFORE UPDATE/DELETE` triggers on `ledger_*` and `audit_log` |
| Floating-point drift | Money is `BIGINT` paise end to end |
| Deadlock | Whole-transaction retry, at most 3 attempts |

**Idempotency in detail.** The key row is inserted inside the transaction that moves the money. A duplicate request blocks on that row, fails with a duplicate-key error, rolls back, then reads the stored response and replays it. If the first request rolled back, the key is gone and the retry runs normally.

**Known limit (worth saying out loud).** Every funding debits the single `EXTERNAL` gateway account, so fundings serialise on that one row. Release and refund do not touch it, so they scale per milestone. Splitting the gateway into sharded accounts is the obvious next step; for an MVP the correctness is worth the throughput.

### A bug the stress tests found

The approve-vs-dispute race caught a real integrity hole in round 3 of 100: both calls returned success. `TransitionPolicy` allows `DISPUTED → RELEASED` (that edge exists for the arbitrator), and `approve` only asked "is this transition legal?", so a client could approve a milestone that was already `DISPUTED` and override the arbitrator. The same gap existed in `reclaim`. Both now require their exact source state (`SUBMITTED` and `FUNDED`), and `clientCannotApproveOrReclaimADisputedMilestone` is a deterministic regression test.

---

## Verified stress-test results

Run with `.\mvnw.cmd test` against a local MySQL 8.4 `escrow_test` database, the scheduler disabled, `Day7ConcurrencyStressTest` **without** `@Transactional` so racing threads see committed rows.

**`.\mvnw.cmd test` → Tests run: 30, Failures: 0, Errors: 0, Skipped: 0 → BUILD SUCCESS** (verified 2026-12-15)

| Test class | Tests | Covers |
|---|---|---|
| `AuthIntegrationTest` | 5 | Registration, login, session rotation, CSRF, 401 JSON |
| `ContractIntegrationTest` | 2 | Contract and milestone lifecycle, 403/409/422 cases |
| `FundingAndLedgerIntegrationTest` | 4 | Fund, ledger invariants, sequential and 8-thread idempotency replay, `422` payload mismatch |
| `Day4LifecycleIntegrationTest` | 3 | BLOB upload/download, approve, request changes, reclaim after grace period |
| `Day5GovernanceIntegrationTest` | 2 | Disputes, arbitration, audit trail, `404` for the dev endpoint without the `dev` profile |
| `Day5DevDemoIntegrationTest` | 1 | Fast-forward then auto-release pays exactly once |
| `Day6UiSmokeIntegrationTest` | 2 | JSP pages and inspector APIs |
| `UiGapIntegrationTest` | 6 | Audit rows, dispute history, deliverable metadata |
| **`Day7ConcurrencyStressTest`** | **5** | **The signature concurrency suite, below** |
| **Total** | **30** | |

`Day7ConcurrencyStressTest` (23 s):

| Scenario | Asserts |
|---|---|
| **50 parallel approvals**, distinct idempotency keys, one `SUBMITTED` milestone | exactly 1 × `200`, 49 × `409`, no `5xx`, 1 `RELEASE` ledger transaction, freelancer wallet up once, escrow back to 0, contract `COMPLETED` |
| **Approve vs. dispute × 100 rounds**, fresh `SUBMITTED` milestone each round | exactly one winner every round, never both `RELEASED` and `DISPUTED`, zero `5xx`; the loser always gets `409`; money and dispute rows match the winner. Last run: approve won 55, dispute won 45, so the race is genuinely contested |
| **20 parallel `fund` calls with the same `Idempotency-Key`** | all `200`, identical response bodies, one `FUND` transaction, gateway debited once, one idempotency row |
| **Two final milestones approved simultaneously** (10 rounds, fresh 2-milestone contract each) | both approvals `200`, both `RELEASED`, contract `COMPLETED`, freelancer credited both amounts |
| **Regression: client approve/reclaim on a `DISPUTED` milestone** | both `409`, escrow untouched |

After **every** `Day7ConcurrencyStressTest` method an `@AfterEach` asserts `unbalanced_transactions == 0`, `balance_drift == 0`, that the sum of all account balances is `0`, that every ledger transaction has exactly two entries, and that `/api/inspector/health` logic reports healthy.

---

## Quick start (local WAMP / MySQL 8.4)

**Prerequisites:** JDK 17+, WAMP with **MySQL 8.4** (not MariaDB; WAMP can run both, so check which owns the port), MySQL `max_allowed_packet` above 10 MB.

```powershell
# 1. Create the databases once (MySQL, port 3306)
mysql -u root -e "CREATE DATABASE escrow_db; CREATE DATABASE escrow_test;"

# 2. Run the app with the dev profile (Flyway migrates escrow_db, seeds demo accounts)
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
# open http://localhost:8080

# 3. Run every test (Flyway cleans and re-migrates escrow_test; it refuses any database not ending in _test)
.\mvnw.cmd test
```

Connection settings come from environment variables, defaulting to `root` with a blank password for local WAMP: `DB_URL`, `DB_USER`, `DB_PASSWORD` (app) and `TEST_DB_URL`, `TEST_DB_USER`, `TEST_DB_PASSWORD` (tests). Never commit credentials. For anything beyond a local demo, use separate application and migration database users; the application user should not be granted `DROP`, because `TRUNCATE`/`DROP` skip the append-only triggers.

Never make `dev` the default profile: it enables the demo endpoint and seeded accounts.

### Deploy to Railway

Railway builds the root `Dockerfile`, which runs the app with the `prod` profile on Railway's `PORT`. Add a MySQL service, then set these variables on the app service (`MySQL` is the database service's name):

```
SPRING_DATASOURCE_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/${{MySQL.MYSQLDATABASE}}?allowPublicKeyRetrieval=true&serverTimezone=UTC
SPRING_DATASOURCE_USERNAME=${{MySQL.MYSQLUSER}}
SPRING_DATASOURCE_PASSWORD=${{MySQL.MYSQLPASSWORD}}
```

The URL must start with `jdbc:mysql://`; Railway's own `MYSQL_URL` does not. Flyway creates the schema on first start. The `prod` profile seeds no admin or arbitrator, and registration only creates clients and freelancers. It also switches off any `@escrow.test` admin or arbitrator left in the database by an earlier `dev` run.

`prod` will not start without the three Razorpay variables below (test-mode keys are enough), because simulated funding would let anyone create money.

### Email codes (Brevo)

Sign-up, sign-in by emailed code and "Forgot password?" send mail through Brevo's transactional API:

```
BREVO_API_KEY=xkeysib-...
MAIL_FROM_EMAIL=<a sender verified in Brevo>
MAIL_FROM_NAME=Milestone Escrow
```

New accounts need the emailed code, so without working email nobody can sign up with a password.

With `BREVO_API_KEY` blank, a local run writes each email, code included, to the server log. `prod` logs only that the email was not sent, so codes cannot be delivered there until the variables are set. Setting the key without `MAIL_FROM_EMAIL` stops startup.

### Portfolio demo

Set `ESCROW_DEMO_LOGIN=true` to offer **Try live demo** on a `prod` deployment. Visitors sign in as the demo client or demo freelancer by role, through `POST /api/auth/demo`. The accounts get random passwords, so the browser never holds a credential, and no privileged account can be opened this way. It is refused with live Razorpay keys. Do not run a public site on the `dev` profile: its admin password is in this repository.

### Razorpay (required in `prod`)

With none of these set, funding is simulated (`prod` refuses to start instead). With all three set, clients fund milestones through Razorpay Checkout. Setting only one or two stops startup, and so do live keys on the `dev` profile.

```
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

In the Razorpay dashboard (in the same test or live mode as the keys): keep automatic payment capture on, and add a webhook for `https://<your-host>/api/webhooks/razorpay` with the same webhook secret and the events `payment.captured`, `order.paid`, `payment.failed` and `refund.processed`. The webhook needs a public URL, so on `localhost` only the browser callback runs.

Not ready for other people's money: there are no payouts, escrow refunds and reclaims only credit the in-app wallet, chargebacks and dashboard refunds are not tracked, and holding funds for a third party needs Razorpay's and regulatory clearance. Use test keys until those are settled.

### Seeded `dev` accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@escrow.test` | `Admin@1234` |
| Arbitrator | `arbitrator@escrow.test` | `Arbitrator@1234` |
| Client | `client@escrow.test` | `Client@1234` |
| Freelancer | `freelancer@escrow.test` | `Freelancer@1234` |

These passwords exist only for local `dev` runs. The browser never receives them: `/app/demo` offers the client and freelancer by role, so sign in as arbitrator or admin with the form.

---

## 5-minute viva demo

Use two browser windows: one for the actor, one pinned to **`/inspector`** as Admin so the books are visible the whole time.

1. **Show the books balance (0:00).** Sign in as Admin, open `/inspector`. Both health badges read **0**. Leave it open; it refreshes every 3 s.
2. **Create and fund (0:30).** As **Client**, create a contract for `freelancer@escrow.test`, add a milestone. As **Freelancer**, accept it. As Client, **Fund**: the dialog states the amount and recipient. In the Inspector a `FUND` row appears: `EXTERNAL → ESCROW`, and the gateway balance goes negative by exactly that amount.
3. **Deliver and approve (1:30).** As Freelancer, upload a file (SHA-256 is stored). As Client, **Approve & Release**. The Inspector shows a `RELEASE` row, escrow back to ₹0.00, freelancer wallet up.
4. **Auto-release (2:30).** Repeat fund and upload on a second milestone but do not approve. As Admin, press **Expire review (auto-release)**. The milestone releases; the audit trail shows `SYSTEM / SCHEDULER` as the actor.
5. **Overdue reclaim (3:30).** Fund a third milestone. As Admin, press **Expire due date and grace period**; as Client, **Reclaim**. A `REFUND` row returns the money to the client wallet.
6. **Dispute (4:15).** Fund and submit a fourth. As Freelancer, open a dispute. As **Arbitrator**, resolve it `RELEASE` or `REFUND`. Point out that Client cannot approve a disputed milestone (`409`).
7. **Close (5:00).** Back on the Inspector: books still balance. Mention the stress suite: 50 parallel approvals produce exactly one `RELEASE`.

The same fast-forward as an API call (Admin session cookie and CSRF token required, `dev` profile only):

```powershell
curl.exe -X POST http://localhost:8080/api/dev/milestones/42/expire `
  -H "Content-Type: application/json" `
  -H "X-CSRF-Token: <csrfToken from /api/auth/login>" `
  -b "ESCROW_SESSION=<cookie>" `
  -d '{ "deadline": "REVIEW" }'
```

`REVIEW` needs a `SUBMITTED` milestone and runs `AutoReleaseJob` once after commit. `DUE` needs a `FUNDED` milestone and moves `due_at` past the 48 h grace period. It only moves a deadline: money still moves through the normal release and reclaim code, and the call writes a `DEMO_EXPIRE` audit row. Without the `dev` profile the endpoint does not exist and returns `404`.

---

## REST API reference

JSON over HTTP with a session cookie (`ESCROW_SESSION`, `HttpOnly`, `SameSite=Lax`). Every state-changing request needs an `X-CSRF-Token` header. Rows marked **\*** also require an `Idempotency-Key` header (max 64 characters).

| Method and path | Who |
|---|---|
| `POST /api/auth/register`, `/login`, `/logout` | anyone |
| `GET`, `POST /api/auth/demo` (POST is a 404 while the demo is off) | anyone |
| `GET /api/auth/me` | signed in |
| `POST /api/contracts` | client |
| `POST /api/contracts/{id}/accept` | that freelancer |
| `POST /api/contracts/{id}/milestones` | that client |
| `GET /api/contracts/{id}` | either party, arbitrator, admin |
| `GET /api/contracts` | own contracts (all for admin, arbitrator) |
| `POST /api/milestones/{id}/fund` **\*** | client |
| `POST /api/milestones/{id}/cancel` **\*** | client |
| `POST /api/milestones/{id}/deliverables` **\*** (multipart, `file`, max 10 MB) | freelancer |
| `GET /api/deliverables/{id}/download` | parties, arbitrator, admin |
| `POST /api/milestones/{id}/approve` **\*** | client |
| `POST /api/milestones/{id}/request-changes` **\*** | client |
| `POST /api/milestones/{id}/reclaim` **\*** | client |
| `POST /api/milestones/{id}/disputes` **\*** | either party |
| `GET /api/milestones/{id}/disputes` | either party, arbitrator, admin |
| `GET /api/disputes` | arbitrator, admin (open queue) |
| `POST /api/disputes/{id}/resolve` **\*** | arbitrator |
| `GET /api/wallet`, `/api/wallet/entries` | owner |
| `GET /api/inspector/ledger`, `/audit`, `/accounts` | admin (all), parties (own contracts) |
| `GET /api/inspector/health` | admin |
| `POST /api/dev/milestones/{id}/expire` (`dev` profile only) | admin |

UI routes: `/`, `/login`, `/register`, `/dashboard`, `/inspector`, `/health-ui`.

**Payloads**

```json
// POST /api/contracts
{ "freelancerEmail": "dev@example.test", "title": "Landing page", "reviewWindowHours": 72 }

// POST /api/contracts/{id}/milestones
{ "title": "Wireframes", "description": "Five screens", "amountPaise": 500000, "dueAt": "2027-01-15T12:00:00Z" }

// POST /api/milestones/{id}/disputes
{ "reason": "Two of five screens are missing" }

// POST /api/disputes/{id}/resolve
{ "resolution": "REFUND", "notes": "Deliverable incomplete" }

// POST /api/dev/milestones/{id}/expire
{ "deadline": "REVIEW" }
```

**Errors** are always `{ "code": "...", "message": "..." }`.

| HTTP | Meaning |
|---|---|
| `401` / `403` | Not signed in / not yours |
| `404` | Not found (also the `dev` endpoint without the `dev` profile) |
| `409` | Status does not allow this action, or you lost a race |
| `422` | Invalid input, or an idempotency key reused with a different request |

---

## Security

BCrypt password hashes; new session id on login; `HttpOnly` `SameSite` cookies; CSRF token on every state-changing request; ownership checks as well as role checks; self-registration creates only `CLIENT` or `FREELANCER`; uploads capped at 10 MB, always served as attachments with `nosniff`, SHA-256 stored; all user text printed through `<c:out>` or escaped in JS.

## Repository map

| Path | What |
|---|---|
| [`architecture.md`](architecture.md) | Build spec: rules, layers, concurrency, tests |
| [`gemini.md`](gemini.md) | Schemas, invariants, API |
| [`db/schema.sql`](db/schema.sql) | DDL (copied to the Flyway migration `V1__schema.sql`) |
| [`DESIGN_BRIEF.md`](DESIGN_BRIEF.md), [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | UI grammar and token contract |
| [`docs/UI_GAP_AUDIT.md`](docs/UI_GAP_AUDIT.md) | Audit of gaps, with status |
| [`PROJECT_STATE.md`](PROJECT_STATE.md) | Day-by-day build log |
