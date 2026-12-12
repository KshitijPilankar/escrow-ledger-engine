# Milestone Escrow: Architecture (build spec)

A client funds each milestone up front. The money sits in escrow until the work is approved, auto-released, reclaimed or arbitrated. The payment gateway is simulated.

## 1. Business rules (confirmed)

All eight are confirmed for the MVP.

| # | Question | Rule |
|---|---|---|
| 1 | How long may the client take to review? | 72 h, set per contract |
| 2 | Client stays silent after that? | Auto-release to freelancer |
| 3 | May the client dispute after the window closes but before the scheduler runs? | No |
| 4 | Freelancer misses the due date? | Client may reclaim after a 48 h grace period; not automatic |
| 5 | How many change requests? | 2, each giving a new due date 72 h ahead |
| 6 | Who settles disputes? | A seeded ARBITRATOR account |
| 7 | Can a dispute split the money? | No: all release or all refund |
| 8 | Platform fee, withdrawals, currencies | None, none, INR only |

## 2. Stack

Java 17+, Spring Boot 3 (packaged as WAR so JSP works), MySQL 8.4, Flyway, Hibernate, JDBC, JSP with Tailwind CSS, JUnit 5 against local MySQL (Testcontainers optional).
If your college requires plain Spring, the layers below stay the same.

### JSP on Spring Boot 3 (Jakarta EE)

Add these to `pom.xml`, with no versions: the Spring Boot parent manages them.

| groupId : artifactId | scope | Why |
|---|---|---|
| `org.springframework.boot:spring-boot-starter-web` | compile | MVC and REST |
| `org.springframework.boot:spring-boot-starter-tomcat` | provided | WAR packaging |
| `org.apache.tomcat.embed:tomcat-embed-jasper` | provided | Compiles JSPs |
| `jakarta.servlet.jsp.jstl:jakarta.servlet.jsp.jstl-api` | compile | JSTL API |
| `org.glassfish.web:jakarta.servlet.jsp.jstl` | compile | JSTL implementation; the API alone fails at runtime |

- `<packaging>war</packaging>`, and the application class extends `SpringBootServletInitializer`.
- Views live in `src/main/webapp/WEB-INF/views/`; set `spring.mvc.view.prefix=/WEB-INF/views/` and `spring.mvc.view.suffix=.jsp`.
- Imports are `jakarta.servlet.*`, never `javax.servlet.*`.
- JSTL tag: `<%@ taglib prefix="c" uri="jakarta.tags.core" %>`.

## 3. Layers

```
JSP pages + Servlet session          REST /api (JSON)
                 \                    /
                  Controllers  (validate, authenticate, route)
                               |
                  Services     (ownership rules, transactions, state changes)
                  /                          \
     Hibernate repositories            JDBC DAOs
     users, contracts, deliverables    milestones status, accounts, ledger,
                                       idempotency
                               |
                             MySQL
Scheduler -> Services (same code path as a user action)
```

Your project constitution's three layers map as: **Architecture** = this file and `gemini.md`; **Navigation** = controllers and services; **Tools** = small single-purpose classes (`LedgerPoster`, `TransitionPolicy`, `IdempotencyStore`).
**Deviation:** the constitution names Python scripts for the Tools layer. This project must be Java, so those are Java classes.

```
com.example.escrow
  web/         controllers, JSP servlets, error handler
  service/     ContractService, EscrowService, DisputeService
  domain/      entities, MilestoneStatus, TransitionPolicy
  ledger/      LedgerPoster, AccountDao, MilestoneDao (JDBC)
  idempotency/ IdempotencyStore
  security/    SessionFilter, role and ownership checks
  aop/         AuditAspect, DeadlockRetryAspect
  scheduler/   AutoReleaseJob
  dev/         DemoController (dev profile only)
```

## 4. Milestone state machine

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

Approval releases the money in the same transaction, so there is no separate APPROVED state.

| Money movement | From | To |
|---|---|---|
| Fund | gateway (EXTERNAL) | milestone ESCROW |
| Release | milestone ESCROW | freelancer WALLET |
| Refund | milestone ESCROW | client WALLET |

A wallet account is created at registration, and an escrow account when its milestone is added.

A contract starts as DRAFT, becomes ACTIVE when the freelancer accepts (required before funding), and COMPLETED when every milestone is RELEASED, REFUNDED or CANCELLED.

## 5. Concurrency and integrity

Every state change runs in one database transaction at READ COMMITTED:

1. Insert the idempotency key.
2. Lock in this order: **contract → milestone → accounts by ascending id** (`SELECT ... FOR UPDATE`).
3. Re-check status, deadline and ownership *after* locking, using database time.
4. Insert the ledger transaction and its two entries, update balances and status.
5. Write the audit row, store the response, commit.

The contract lock stops two final milestones finishing at once and both leaving the contract ACTIVE.

| Failure | Defence |
|---|---|
| Approve and dispute arrive together | Row lock; the loser sees the new status and gets 409 |
| Release and refund both attempted | `uq_one_settlement` unique key |
| Double click or network retry | `(user_id, idem_key)` primary key |
| Negative escrow or wallet | `ck_account_balance` |
| History edited | Append-only triggers |
| Deadlock | Retry the whole transaction, at most 3 times |

**Idempotency:** the key row is inserted in the same transaction as the money movement. A duplicate request waits on it, fails with a duplicate-key error, rolls back, then reads the stored response. If the first request rolled back, the key is gone and the retry runs normally. The same key with a different request hash returns 422.

**Hibernate with JDBC:** use one `JpaTransactionManager` so both share a connection. Money paths change rows through JDBC only, so Hibernate never holds a stale copy of a balance or status.

**AOP order, outer to inner:** deadlock retry → transaction → audit. The audit row then commits or rolls back with the change. Calls within the same class skip Spring proxies, so keep these annotations on methods called from another bean.

**Auto-release job:** every minute, select up to 50 SUBMITTED milestones past their deadline, then handle each in its own transaction with the same locks and re-checks.

**Known limit:** every funding updates the single gateway account, so fundings run one at a time. That is acceptable for an MVP and worth mentioning in an interview.

### Demo fast-forward (dev profile only)

For showing auto-release and overdue reclaim in a 5-minute viva.

`POST /api/dev/milestones/{id}/expire` with `{ "deadline": "REVIEW" }` or `{ "deadline": "DUE" }`

| Value | Allowed status | Sets | Then |
|---|---|---|---|
| REVIEW | SUBMITTED | `review_deadline` = now − 1 s | Runs `AutoReleaseJob` once, after commit |
| DUE | FUNDED | `due_at` = now − 48 h − 1 s (past the grace period) | Client clicks Reclaim |

- `DemoController` is annotated `@Profile("dev")`, so the endpoint does not exist otherwise. Never make `dev` the default profile.
- ADMIN only, with a CSRF token. Any other status returns 409.
- It takes the same contract and milestone locks and writes a `DEMO_EXPIRE` audit row.
- It only moves a deadline. Money still moves through the normal release and reclaim code.
- A dev-only seed creates the ADMIN, ARBITRATOR and demo accounts.

## 6. Security

- BCrypt password hashes; new session id at login; HttpOnly, SameSite cookies.
- CSRF token on every state-changing request.
- Check ownership as well as role: a client may act only on their own contracts.
- Self-registration creates only CLIENT or FREELANCER accounts.
- Uploads: 10 MB limit, always downloaded as attachments, SHA-256 stored. Set MySQL `max_allowed_packet` above 10 MB.
- The application's database user gets no DROP or ALTER; migrations use a separate user. If binary logging is on, that user also needs rights to create triggers.

## 7. UI

- Tailwind through the CDN in a shared JSP header: `<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>`.
- Dark by default: `<body class="bg-slate-950 text-slate-100">`; cards in `slate-900`, one colour badge per milestone status.
- The CDN needs internet. Keep a downloaded copy in `static/js/` as the viva fallback. Tailwind intends this script for development, so say so if asked.
- Print user text with `<c:out>` to prevent XSS. JSP reads `${...}` as its own expression, so put JavaScript that uses template literals in `.js` files.

### Ledger and Audit Inspector

A read-only page that refreshes every 3 seconds:

- **Ledger:** time, type, milestone, debit account, credit account, amount, actor.
- **Audit:** time, actor, action, from status, to status.
- **Health badges:** count of unbalanced transactions and of accounts whose balance differs from their entries. Both must show 0.
- **Accounts:** gateway, escrow and wallet balances.

ADMIN sees everything. A client or freelancer sees only rows for their own contracts, without the health badges or the gateway balance.

Data comes from `GET /api/inspector/ledger`, `/audit`, `/accounts` and `/health`.

## 8. Build order

1. Migrations, registration, login, sessions.
2. Contracts and milestones (Hibernate).
3. Ledger, funding, idempotency (JDBC). Test these first and hardest.
4. Submit, approve, request changes, reclaim.
5. Auto-release job, disputes, audit aspect, demo fast-forward.
6. JSP screens with the inspector, API docs, README. Docker Compose is optional.

## 9. Tests

### Local MySQL by default

```
jdbc:mysql://localhost:3306/escrow_test
```

- Use MySQL 8.4, not MariaDB. WAMP can run both, so check which one owns the port.
- Create `escrow_test` once. Read the URL, user and password from `TEST_DB_URL`, `TEST_DB_USER`, `TEST_DB_PASSWORD`; commit no passwords.
- `db/schema.sql` becomes `src/main/resources/db/migration/V1__schema.sql`.
- The triggers block DELETE, so do not clean up row by row. Run Flyway `clean` then `migrate` once per test run, and give each test its own users and contracts.
- Allow `clean` only in the test profile (`spring.flyway.clean-disabled=false`), and abort unless the database name ends in `_test`.
- With binary logging on, creating triggers needs `log_bin_trust_function_creators=1` or a sufficiently privileged test user.
- Concurrency tests must not use `@Transactional` rollback: threads need to see committed rows.
- Turn the scheduler off in tests and call the job directly.
- Testcontainers is optional: `mvn test -Ptestcontainers` runs the same tests in Docker.

### Tests that sell the project

- 50 parallel approvals produce exactly one RELEASE.
- Approve racing dispute, repeated 100 times, never produces both outcomes.
- The same idempotency key sent in parallel charges once.
- Two final milestones settled together complete the contract.
- After every test: each ledger transaction sums to zero and each balance equals the sum of its entries.
- Fast-forward then auto-release pays once; the endpoint returns 404 without the `dev` profile.
