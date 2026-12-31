# Milestone Escrow — 7-Day Sprint State (Elephant-Goldfish Model)

**Single Source of Truth:** [architecture.md](../architecture.md), [GEMINI.md](gemini.md), [db/schema.sql](../../db/schema.sql)

## Sprint Workflow Rule
- At the end of every Day's sprint, after all tests pass and `PROJECT_STATE.md` is updated, commit all changes and push cleanly to `main` (`origin`: `https://github.com/KshitijPilankar/escrow-ledger-engine.git`). Always run `git push` with `GIT_TERMINAL_PROMPT=0` and `-c credential.interactive=never` so it never hangs on a credential prompt. Never commit DB passwords, tokens, or `target/`.

## Environment (Verified)
- **Java:** JDK 26.0.1 (`C:\Program Files\Java\jdk-26.0.1\`), compiling with `<java.version>17</java.version>`.
- **Build Tool:** Maven Wrapper (`.\mvnw.cmd`, Apache Maven 3.9.9, wrapper 3.3.2).
- **Database:** WAMP MySQL `8.4.7` on `127.0.0.1:3306` (`wampmysqld64`, `log_bin=0`, `max_allowed_packet=64MB`).
  - Note: MariaDB (`wampmariadb64`) is on port `3307` — **do NOT connect to 3307**.
  - Databases created: `escrow_db`, `escrow_test`.

---

## 7-Day Build Plan (from `architecture.md` §8)

- [x] **Day 1: Foundation, Migrations, and Auth** *(Completed)*
  - Maven WAR project (`pom.xml`), `SpringBootServletInitializer`, Jakarta EE JSP/JSTL deps.
  - `V1__schema.sql` copied from `db/schema.sql`, `application.properties`, `application-test.properties` (with `_test` DB guard), `application-dev.properties` + `@Profile("dev")` seeder (ADMIN, ARBITRATOR, demo CLIENT, demo FREELANCER + `WALLET` accounts).
  - `POST /api/auth/register`, `/login`, `/logout`, `SessionFilter` (auth + CSRF), global JSON exception handler.
  - JSP smoke-test page (`/health-ui`) + JUnit 5 integration tests against `escrow_test`.
- [x] **Day 2: Contracts and Milestones (Hibernate)** *(Completed)*
  - JPA entities (`Contract`, `Milestone`), `ContractStatus`, `MilestoneStatus`, `TransitionPolicy`, `ContractRepository`, `MilestoneRepository`.
  - `ContractService` & `ContractController`: `POST /api/contracts`, `POST /api/contracts/{id}/accept`, `POST /api/contracts/{id}/milestones`, `GET /api/contracts/{id}`, `GET /api/contracts` (auto-creates `ESCROW` account per milestone).
- [x] **Day 3: Ledger, Funding, and Idempotency (JDBC)** *(Completed)*
  - `LedgerPoster`, `AccountDao`, `MilestoneDao`, `IdempotencyStore` (pure JDBC sharing `JpaTransactionManager`).
  - `DeadlockRetryAspect` + `POST /api/milestones/{id}/fund` & `cancel`, `GET /api/wallet`, `GET /api/wallet/entries`.
  - Invariant & idempotency tests.
- [x] **Day 4: Submit, Approve, Request Changes, Reclaim** *(Completed)*
  - Deliverable upload (`POST /api/milestones/{id}/deliverables`, multipart, 10MB limit, SHA-256) & download.
  - `approve`, `request-changes` (max 2 revisions, +72h dueAt), `reclaim` (48h grace period after `dueAt`).
  - Contract completion transition (`COMPLETED` when all milestones terminal).
- [x] **Day 5: Auto-Release Job, Disputes, Audit Aspect, Demo Fast-Forward** *(Completed)*
  - `AuditAspect` (AOP order: deadlock retry → transaction → audit).
  - `AutoReleaseJob` (every minute, batch 50, separate tx per milestone).
  - `POST /api/milestones/{id}/disputes` & `POST /api/disputes/{id}/resolve` (ARBITRATOR).
  - `DemoController` (`@Profile("dev")`, `POST /api/dev/milestones/{id}/expire`).
- [x] **Day 6: JSP Screens, Wallet & Ledger/Audit Inspector** *(Completed)*
  - Shared JSP header/layout with Tailwind CDN + local fallback in `static/js/tailwind-fallback.js`.
  - Login/Register, Dashboard (CLIENT, FREELANCER, ARBITRATOR, ADMIN dev fast-forward), Wallet, and Live 3s-polling Inspector (`/api/inspector/ledger`, `/audit`, `/accounts`, `/health`).
- [x] **Day 7: Concurrency Stress Tests, Final UI Audit & README** *(Completed)*
  - 50 parallel approvals, approve-vs-dispute race x100, 20-thread duplicate idempotency key, two final milestones completing the contract, dev-profile 404 check (Day 5).
  - D3-D5 browser audit finished; recruiter-grade `README.md`; full suite verified.

## PROJECT STATUS: COMPLETE (2026-12-15)

Full suite: `.\mvnw.cmd test` -> **30 tests, 0 failures, 0 errors, 0 skipped, BUILD SUCCESS**.

---

## Day-by-Day Completion Log

### Day 1: Foundation, Migrations, and Auth (Completed)
- **Maven & App Bootstrap:**
  - Created [pom.xml](../../pom.xml) (Spring Boot `3.4.5`, `<packaging>war</packaging>`, `<java.version>17</java.version>`, Jakarta EE JSP/JSTL deps, JPA, JDBC, AOP, Validation, Flyway + `flyway-mysql`, `mysql-connector-j`, `spring-security-crypto`).
  - Generated Maven Wrapper (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties` using Apache Maven `3.9.9`).
  - Created [EscrowApplication.java](../../src/main/java/com/example/escrow/EscrowApplication.java) extending `SpringBootServletInitializer` with `@EnableScheduling`.
- **Database, Flyway & Profiles:**
  - Copied `db/schema.sql` to [V1__schema.sql](../../src/main/resources/db/migration/V1__schema.sql).
  - Configured [application.properties](../../src/main/resources/application.properties) (`escrow_db` on MySQL 8.4.7 port `3306`, `ddl-auto=validate`, `ESCROW_SESSION` HttpOnly/SameSite=lax cookie, 10MB upload limit, JSP prefix/suffix).
  - Configured [application-test.properties](../../src/main/resources/application-test.properties) (`escrow_test`, `clean-disabled=false`, scheduler disabled) + [TestFlywayConfig.java](../../src/main/java/com/example/escrow/config/TestFlywayConfig.java) (`_test` DB catalog safety guard before `flyway.clean()`).
  - Configured [application-dev.properties](../../src/main/resources/application-dev.properties) + [DevDataSeeder.java](../../src/main/java/com/example/escrow/dev/DevDataSeeder.java) (`@Profile("dev")`) seeding `admin@escrow.test`, `arbitrator@escrow.test`, `client@escrow.test`, `freelancer@escrow.test`, each with a `WALLET` row in `accounts`.
- **Auth, Security & Error Handling:**
  - [User.java](../../src/main/java/com/example/escrow/domain/User.java), [UserRole.java](../../src/main/java/com/example/escrow/domain/UserRole.java), [UserRepository.java](../../src/main/java/com/example/escrow/domain/UserRepository.java).
  - [AuthService.java](../../src/main/java/com/example/escrow/service/AuthService.java): BCrypt hashing, `CLIENT`/`FREELANCER` self-registration check, atomic `WALLET` creation in `accounts`.
  - [AuthController.java](../../src/main/java/com/example/escrow/web/AuthController.java): `POST /api/auth/register`, `/login` (session ID rotation + `SecureRandom` CSRF token), `/logout`, `GET /api/auth/me`.
  - [SessionFilter.java](../../src/main/java/com/example/escrow/security/SessionFilter.java) & [SecurityConfig.java](../../src/main/java/com/example/escrow/security/SecurityConfig.java): enforces session auth on `/api/**` and `X-CSRF-Token` validation on state-changing requests.
  - [GlobalExceptionHandler.java](../../src/main/java/com/example/escrow/web/GlobalExceptionHandler.java), [ApiException.java](../../src/main/java/com/example/escrow/web/ApiException.java), [ErrorResponse.java](../../src/main/java/com/example/escrow/web/ErrorResponse.java): `{ "code": "...", "message": "..." }` JSON errors.
- **Verification:**
  - JSP smoke test: [HealthUiController.java](../../src/main/java/com/example/escrow/web/HealthUiController.java) + [health-ui.jsp](../../src/main/webapp/WEB-INF/views/health-ui.jsp).
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](../../src/test/java/com/example/escrow/AuthIntegrationTest.java)): **5/5 tests passed** (`jspHealthUiRendersWithJstl`, `registerCreatesUserAndWalletAccount`, `registerRejectsAdminOrArbitratorRole`, `loginRotatesSessionSetsHttpOnlyCookieAndEnforcesCsrfOnLogout`, `unauthenticatedApiRequestReturns401Json`).
- **Next (Day 2):**
  - Implement Hibernate entities (`Contract`, `Milestone`, `Deliverable`, etc.), `MilestoneStatus`, `TransitionPolicy`, and contract/milestone endpoints (`POST /api/contracts`, `/accept`, `/milestones`, `GET /api/contracts/{id}`) with automatic `ESCROW` account creation per milestone.

### Day 2: Contracts and Milestones (Completed)
- **Domain & Repositories:**
  - [Contract.java](../../src/main/java/com/example/escrow/domain/Contract.java), [ContractStatus.java](../../src/main/java/com/example/escrow/domain/ContractStatus.java), [ContractRepository.java](../../src/main/java/com/example/escrow/domain/ContractRepository.java).
  - [Milestone.java](../../src/main/java/com/example/escrow/domain/Milestone.java), [MilestoneStatus.java](../../src/main/java/com/example/escrow/domain/MilestoneStatus.java), [MilestoneRepository.java](../../src/main/java/com/example/escrow/domain/MilestoneRepository.java).
  - [TransitionPolicy.java](../../src/main/java/com/example/escrow/domain/TransitionPolicy.java): contract & milestone state transition rules and terminal status check.
- **Service & REST API:**
  - [ContractService.java](../../src/main/java/com/example/escrow/service/ContractService.java): `createContract` (client-only, freelancer role & non-self validation, starts `DRAFT`), `acceptContract` (assigned freelancer only, `DRAFT -> ACTIVE`), `addMilestone` (contract client only, sequential `seq`, `amountPaise > 0`, atomic `ESCROW` row creation in `accounts`), `getContract` (parties/arbitrator/admin only, ordered milestones), `listContracts` (party-scoped or all for admin/arbitrator).
  - [ContractController.java](../../src/main/java/com/example/escrow/web/ContractController.java): `POST /api/contracts`, `POST /api/contracts/{id}/accept`, `POST /api/contracts/{id}/milestones`, `GET /api/contracts/{id}`, `GET /api/contracts`.
- **Verification:**
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](../../src/test/java/com/example/escrow/AuthIntegrationTest.java) + [ContractIntegrationTest.java](../../src/test/java/com/example/escrow/ContractIntegrationTest.java)): **7/7 tests passed** (happy path with `ESCROW` account creation + 403/409/422 negative cases).
- **Next (Day 3):**
  - Implement `LedgerPoster`, `AccountDao`, `MilestoneDao`, `IdempotencyStore` (pure JDBC sharing `JpaTransactionManager`), `DeadlockRetryAspect`, and `POST /api/milestones/{id}/fund` & `cancel`.

### Day 3: Ledger, Funding, and Idempotency (Completed)
- **JDBC DAOs & Double-Entry Ledger:**
  - [AccountDao.java](../../src/main/java/com/example/escrow/ledger/AccountDao.java), [AccountType.java](../../src/main/java/com/example/escrow/ledger/AccountType.java), [AccountRow.java](../../src/main/java/com/example/escrow/ledger/AccountRow.java), [WalletEntryRow.java](../../src/main/java/com/example/escrow/ledger/WalletEntryRow.java): account lookups (`EXTERNAL`, `WALLET`, `ESCROW`), strict ascending `id` `SELECT ... FOR UPDATE` locking, JDBC balance updates, and wallet entry queries.
  - [MilestoneDao.java](../../src/main/java/com/example/escrow/ledger/MilestoneDao.java): JDBC `FOR UPDATE` locking for contracts and milestones and status updates (avoiding stale Hibernate state).
  - [LedgerPoster.java](../../src/main/java/com/example/escrow/ledger/LedgerPoster.java), [LedgerTransactionType.java](../../src/main/java/com/example/escrow/ledger/LedgerTransactionType.java): inserts `ledger_transactions` (supporting `NULL` `actor_id` for scheduler) and two balanced `ledger_entries` summing to `0`, updating balances in the same `JpaTransactionManager` transaction.
  - [RetryOnDeadlock.java](../../src/main/java/com/example/escrow/aop/RetryOnDeadlock.java), [DeadlockRetryAspect.java](../../src/main/java/com/example/escrow/aop/DeadlockRetryAspect.java): outer AOP retry (up to 3 attempts) on MySQL deadlocks/lock-wait timeouts.
- **Idempotency Engine:**
  - [IdempotencyStore.java](../../src/main/java/com/example/escrow/idempotency/IdempotencyStore.java), [IdempotentExecutor.java](../../src/main/java/com/example/escrow/idempotency/IdempotentExecutor.java): SHA-256 request hashing, insert-first inside `READ COMMITTED`, replay on duplicate key with matching hash, `422 IDEMPOTENCY_CONFLICT` on payload mismatch.
- **Service & REST Endpoints:**
  - [EscrowService.java](../../src/main/java/com/example/escrow/service/EscrowService.java): `fundMilestone` (insert idempotency key -> lock `contract` -> lock `milestone` -> lock `EXTERNAL`/`ESCROW` by ascending `id` -> re-check -> post `FUND` -> `FUNDED`), `cancelMilestone` (`PENDING_FUNDING -> CANCELLED`, transitioning contract to `COMPLETED` or `CANCELLED` if all milestones terminal), and wallet queries.
  - [MilestoneController.java](../../src/main/java/com/example/escrow/web/MilestoneController.java), [WalletController.java](../../src/main/java/com/example/escrow/web/WalletController.java): `POST /api/milestones/{id}/fund`, `POST /api/milestones/{id}/cancel`, `GET /api/wallet`, `GET /api/wallet/entries`.
- **Verification:**
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](../../src/test/java/com/example/escrow/AuthIntegrationTest.java) + [ContractIntegrationTest.java](../../src/test/java/com/example/escrow/ContractIntegrationTest.java) + [FundingAndLedgerIntegrationTest.java](../../src/test/java/com/example/escrow/FundingAndLedgerIntegrationTest.java)): **11/11 tests passed** (balance & zero-sum ledger invariants, sequential & 8-thread parallel idempotency replay, `422` payload conflict, `403`/`409`/`422` negative cases, cancellation & wallet endpoints).
- **Next (Day 4):**
  - Implement deliverable upload/download (`POST /api/milestones/{id}/deliverables`), `approve`, `request-changes`, and `reclaim`.

### Day 4: Deliverables, Approval/Release, Request Changes & Reclaim (Completed)
- **Deliverables (JDBC BLOB):**
  - [DeliverableDao.java](../../src/main/java/com/example/escrow/ledger/DeliverableDao.java): JDBC `GeneratedKeyHolder` insert into `deliverables` (`MEDIUMBLOB`, `BINARY(32)` SHA-256) and join-based download lookup.
  - [DeliverableService.java](../../src/main/java/com/example/escrow/service/DeliverableService.java): `uploadDeliverable` (freelancer-only, `FUNDED -> SUBMITTED`, 1 byte–10 MB size check, SHA-256 digest, `review_deadline = UTC_TIMESTAMP + review_window_hours`, idempotent) and `downloadDeliverable` (client/freelancer/arbitrator/admin access check).
  - [DeliverableController.java](../../src/main/java/com/example/escrow/web/DeliverableController.java): `GET /api/deliverables/{id}/download` serving `Content-Disposition: attachment; filename="..."` and `X-Content-Type-Options: nosniff`.
- **Settlement & Revision Flows:**
  - [MilestoneDao.java](../../src/main/java/com/example/escrow/ledger/MilestoneDao.java): added `markSubmitted`, `requestChanges` (`revision_count + 1`, `review_deadline = NULL`, `due_at = GREATEST(due_at, UTC_TIMESTAMP(6)) + 72h`), and `currentUtcTimestamp`.
  - [EscrowService.java](../../src/main/java/com/example/escrow/service/EscrowService.java): added `approveMilestone` (`SUBMITTED -> RELEASED`, `ESCROW -> freelancer WALLET`, `<= review_deadline`), `requestChanges` (`SUBMITTED -> FUNDED`, max 2 revisions, `<= review_deadline`), `reclaimOverdueMilestone` (`FUNDED -> REFUNDED`, `> due_at + 48h` grace period, `ESCROW -> client WALLET`), and shared `completeContractIfAllTerminal`.
  - [MilestoneController.java](../../src/main/java/com/example/escrow/web/MilestoneController.java): added `POST /api/milestones/{id}/deliverables`, `/approve`, `/request-changes`, and `/reclaim`.
- **Verification:**
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](../../src/test/java/com/example/escrow/AuthIntegrationTest.java) + [ContractIntegrationTest.java](../../src/test/java/com/example/escrow/ContractIntegrationTest.java) + [FundingAndLedgerIntegrationTest.java](../../src/test/java/com/example/escrow/FundingAndLedgerIntegrationTest.java) + [Day4LifecycleIntegrationTest.java](../../src/test/java/com/example/escrow/Day4LifecycleIntegrationTest.java)): **14/14 tests passed** (BLOB upload/download + SHA-256 + security headers, approval & contract completion, 2-revision limit & expired review window 409, 48h grace period reclaim & refund, and ledger/balance invariants).
- **Next (Day 5):**
  - Implement `AuditAspect`, `AutoReleaseJob`, `DisputeService` / `DisputeController`, and `DemoController` (`@Profile("dev")`).

### Day 5: Auto-Release Scheduler, Disputes, Audit Aspect, Demo & Inspector (Completed)
- **Spring AOP Audit Trail & Ordering:**
  - [EscrowApplication.java](../../src/main/java/com/example/escrow/EscrowApplication.java): `@EnableTransactionManagement(order = 100)` so AOP order is `DeadlockRetryAspect` (`HIGHEST_PRECEDENCE`) -> `@Transactional` (`100`) -> [AuditAspect.java](../../src/main/java/com/example/escrow/aop/AuditAspect.java) (`200`).
  - [Audited.java](../../src/main/java/com/example/escrow/aop/Audited.java), [AuditContext.java](../../src/main/java/com/example/escrow/aop/AuditContext.java), [AuditDao.java](../../src/main/java/com/example/escrow/ledger/AuditDao.java): append-only `audit_log` writes inside the active transaction across all state-changing service methods.
- **Auto-Release Scheduler:**
  - [AutoReleaseJob.java](../../src/main/java/com/example/escrow/scheduler/AutoReleaseJob.java): `@Scheduled(fixedDelayString = "${escrow.auto-release.fixed-delay-ms:60000}")` batching up to 50 expired `SUBMITTED` milestones, invoking `EscrowService.autoReleaseMilestone` per milestone in its own transaction (`actor_id = NULL`).
- **Disputes & Arbitration:**
  - [DisputeDao.java](../../src/main/java/com/example/escrow/ledger/DisputeDao.java), [DisputeService.java](../../src/main/java/com/example/escrow/service/DisputeService.java), [DisputeController.java](../../src/main/java/com/example/escrow/web/DisputeController.java): `POST /api/milestones/{id}/disputes` (parties only, `FUNDED` or `SUBMITTED <= review_deadline`) and `POST /api/disputes/{id}/resolve` (`ARBITRATOR` only, `RELEASE` or `REFUND`, strict lock order, ledger posting, contract completion).
- **Demo Fast-Forward & Inspector APIs:**
  - [DemoService.java](../../src/main/java/com/example/escrow/dev/DemoService.java), [DemoController.java](../../src/main/java/com/example/escrow/dev/DemoController.java) (`@Profile("dev")`, ADMIN + CSRF): `POST /api/dev/milestones/{id}/expire` (`REVIEW` triggers `AutoReleaseJob`; `DUE` shifts past 48h grace period; returns `404` via [GlobalExceptionHandler.java](../../src/main/java/com/example/escrow/web/GlobalExceptionHandler.java) when `dev` profile is inactive).
  - [InspectorDao.java](../../src/main/java/com/example/escrow/ledger/InspectorDao.java), [InspectorController.java](../../src/main/java/com/example/escrow/web/InspectorController.java): `GET /api/inspector/ledger`, `/audit`, `/accounts` (party-scoped without `EXTERNAL` gateway), and `/health` (`ADMIN` only).
- **Verification:**
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](../../src/test/java/com/example/escrow/AuthIntegrationTest.java), [ContractIntegrationTest.java](../../src/test/java/com/example/escrow/ContractIntegrationTest.java), [FundingAndLedgerIntegrationTest.java](../../src/test/java/com/example/escrow/FundingAndLedgerIntegrationTest.java), [Day4LifecycleIntegrationTest.java](../../src/test/java/com/example/escrow/Day4LifecycleIntegrationTest.java), [Day5GovernanceIntegrationTest.java](../../src/test/java/com/example/escrow/Day5GovernanceIntegrationTest.java), [Day5DevDemoIntegrationTest.java](../../src/test/java/com/example/escrow/Day5DevDemoIntegrationTest.java)): **17/17 tests passed**.
- **Next (Day 6):**
  - Implement JSP UI screens (login/register, dashboard, contract/milestone views, wallet, and read-only Ledger & Audit Inspector).

### Day 6: Dark-Mode Tailwind JSP Frontend & Live Ledger/Audit Inspector (Completed)
- **Backend UI Support:**
  - [UiController.java](../../src/main/java/com/example/escrow/web/UiController.java): serves `/`, `/login`, `/register`, `/dashboard`, and `/inspector` with session guards and `isDevProfile` detection.
  - [DeliverableDao.java](../../src/main/java/com/example/escrow/ledger/DeliverableDao.java) & [ContractController.java](../../src/main/java/com/example/escrow/web/ContractController.java): added `latestDeliverableId` / `latestDeliverableName` to `MilestoneResponse`.
  - [DisputeDao.java](../../src/main/java/com/example/escrow/ledger/DisputeDao.java) & [DisputeController.java](../../src/main/java/com/example/escrow/web/DisputeController.java): added `GET /api/disputes` (`ARBITRATOR`/`ADMIN` queue with contract, milestone, and deliverable context).
- **Shared JSP Layout, Offline Fallback & API Helper:**
  - [header.jspf](../../src/main/webapp/WEB-INF/views/fragments/header.jspf) & [footer.jspf](../../src/main/webapp/WEB-INF/views/fragments/footer.jspf): dark theme (`bg-slate-950 text-slate-100`), Tailwind CDN with automatic fallback to [tailwind-fallback.js](../../src/main/resources/static/js/tailwind-fallback.js), `<c:out>` XSS protection, top navigation bar, and toast container.
  - [api.js](../../src/main/resources/static/js/api.js): attaches `X-CSRF-Token` and fresh UUID `Idempotency-Key` on state-changing requests, INR (`₹`) formatting, status badges, and error/success toasts.
- **Role-Based Screens & Live Inspector:**
  - [auth.jsp](../../src/main/webapp/WEB-INF/views/auth.jsp) & [auth.js](../../src/main/resources/static/js/auth.js): Login/Register tabs + `dev`-profile quick-fill panel for seeded accounts.
  - [dashboard.jsp](../../src/main/webapp/WEB-INF/views/dashboard.jsp) & [dashboard.js](../../src/main/resources/static/js/dashboard.js): CLIENT (wallet, contract creation, milestone actions), FREELANCER (wallet, accept contract, multipart deliverable upload, disputes), ARBITRATOR (open disputes queue + `RELEASE`/`REFUND` resolution), ADMIN (`dev` fast-forward `REVIEW`/`DUE` controls).
  - [inspector.jsp](../../src/main/webapp/WEB-INF/views/inspector.jsp) & [inspector.js](../../src/main/resources/static/js/inspector.js): 3-second polling of `/api/inspector/accounts`, `/ledger`, `/audit`, and ADMIN-only `/health` integrity badges.
- **Verification:**
  - Ran `.\mvnw.cmd test` (including [Day6UiSmokeIntegrationTest.java](../../src/test/java/com/example/escrow/Day6UiSmokeIntegrationTest.java)): **19/19 tests passed**.
- **Next (Day 7):**
  - Implement Day 7 concurrency stress tests (50 parallel approvals, approve-vs-dispute race x100, parallel idempotency key, two final milestones completing contract, dev-profile 404 check), API docs, and README.

### UI Hardening: Design System, Gap Fixes & Page Rewrite (Completed, before Day 7)
- **Fixes (IDs from [UI_GAP_AUDIT.md](../UI_GAP_AUDIT.md)):**
  - A1-A8 fixed: UTC due dates, UTF-8 JSPs, audit rows for contract create/accept/add-milestone, reclaim and review-window button states, `@Future` on `dueAt`, wallet entry type.
  - Scheduling moved from `EscrowApplication` to [SchedulingConfig.java](../../src/main/java/com/example/escrow/config/SchedulingConfig.java), gated by `escrow.scheduling.enabled` (default on, off in tests).
  - `spring.web.resources.cache.cachecontrol.no-cache=true` so browsers revalidate JS/CSS and never run old scripts against new JSPs.
- **API:**
  - `GET /api/milestones/{id}/disputes` (parties, arbitrator, admin).
  - `MilestoneResponse` adds `latestDeliverableSizeBytes`, `ContentType`, `Sha256`, `UploadedAt` and `latestDisputeStatus`; dispute views carry the same deliverable metadata.
- **Frontend:**
  - `/login`, `/dashboard`, `/inspector` rewritten on [tokens.css](../../src/main/resources/static/css/tokens.css) and `EscrowUi` ([DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md)).
  - Fund, Approve & Release, cancel, reclaim, dispute and resolve each confirm in a dialog. Money is shown as moved only after the server responds.
- **Verification:**
  - Ran `.\mvnw.cmd test` (adds [UiGapIntegrationTest.java](../../src/test/java/com/example/escrow/UiGapIntegrationTest.java)): **25/25 tests passed**.
  - Browser check against `escrow_test`: client, freelancer, arbitrator and admin flows, plus a 390px pass on the dashboard.
  - Not checked in the browser: inspector at 390px, the admin fast-forward buttons, a full keyboard-only and reduced-motion pass. (All four done in Day 7 below.)

### Day 7: Concurrency Stress Tests, Final UI Audit, README (Completed)
- **Stress suite:** [Day7ConcurrencyStressTest.java](../../src/test/java/com/example/escrow/Day7ConcurrencyStressTest.java), no `@Transactional`, scheduler off, `@AfterEach` asserts `unbalanced_transactions == 0`, `balance_drift == 0`, zero-sum ledger, two entries per transaction, and inspector health.
  - 50 parallel approvals: 1 x 200, 49 x 409, 1 `RELEASE`, wallet credited once.
  - Approve vs dispute x100: exactly one winner every round (last run 55 / 45), no 5xx.
  - 20 parallel `fund` with one `Idempotency-Key`: one `FUND`, identical responses.
  - Two final milestones approved together x10: both `RELEASED`, contract `COMPLETED`.
- **Real bug found and fixed by the race test:** a client could `approve` (and `reclaim`) a `DISPUTED` milestone, because `TransitionPolicy` allows `DISPUTED -> RELEASED/REFUNDED` for the arbitrator and the client paths only checked the matrix. [EscrowService.java](../../src/main/java/com/example/escrow/service/EscrowService.java) now requires `SUBMITTED` for approve and `FUNDED` for reclaim. Regression: `clientCannotApproveOrReclaimADisputedMilestone`.
- **D3-D5 audit (browser, with screenshots):**
  - Inspector at 390px: no horizontal page scroll; ledger milestone column clipped to one line (`.clip`, full text in `title`); rows went from ~9 lines to 35px.
  - Home link raised to a 44x44 tap target (`.app-brand`).
  - Admin fast-forward: `REVIEW` auto-released (actor `SYSTEM / SCHEDULER`); `DUE` moved `due_at` past grace. The `DUE` button now disables with a reason once the grace period is already over.
  - Keyboard only: native modal dialog traps focus, Esc closes, focus returns to the trigger, focus ring visible, skip link first.
  - `prefers-reduced-motion: reduce` (emulated): dialog translate 0 / scale 1, transitions limited to opacity and colours, no keyframe animations running.
  - Console: `/favicon.ico` 404 on every page fixed with an inline icon in [header.jspf](../../src/main/webapp/WEB-INF/views/fragments/header.jspf).
  - Not verified: `/health-ui` (smoke page, still `slate-*`, C11); screen-reader pass; a real phone.
- **README:** [README.md](../../README.md) (overview, architecture, state machine, guarantees, verified results, quick start, viva walkthrough, API table).
- **Open items (not blocking):** B3-B6, C9, C11 in `UI_GAP_AUDIT.md`; separate DB users for app and migrations (the default is still `root` with a blank password for local WAMP).
- **Verification:** `.\mvnw.cmd test` -> **30/30 passed** (Auth 5, Contract 2, Funding 4, Day4 3, Day5 Governance 2, Day5 DevDemo 1, Day6 2, UiGap 6, Day7 5).

---

## UI Redesign: Stages 5 and 6 (Completed, 2026-12-16)

- **Stage 5, motion:** press scale 0.97 on pressables, transform and opacity only, one staggered hero reveal on `/`. No animation on polled tables, ledger, balances or refresh. Reduced motion (emulated) leaves opacity only.
- **Stage 6 scores (self-scored by the builder):**
  - `unslop-anything`: **21/24** (was 17/24). Two detector hits waived as false positives (radio mark dot, reduced-motion loading pulse).
  - `steve-jobs-design-review`: **9/10** (6 of 7 rows). Failed row: "experienced cold", because the reviewer built it.
  - `refactor-screen`: passed. Taste Rubric **14/16** (Hierarchy 1, Character 1, rest 2). Ban list: no hits, counting one filled button per milestone card as one primary action per record.
- **Browser checks at 1440x900 and 390x844:** landing top to bottom; sign-in; client, freelancer, arbitrator and admin views; inspector with a selection held across polls and new rows; Lock funds, Deliver, Approve and release, Raise dispute and Record decision end to end; two-tab session bar; keyboard skip link, Tab, Esc and focus return; loading, load-failure, busy and failed-action states.
- **Changes beyond CSS, JS and JSP:** `GlobalExceptionHandler` now renders `not-found.jsp` for unknown addresses requested by a browser (404); API clients get the same JSON as before. Ledger, concurrency, service and test code are untouched.
- **Removed from scope:** the visible "Launch video coming soon" box on `/`. The frame appears once `video_src` is set.
- **Local data (`escrow_db` only):** four accounts renamed, seed milestone text replaced, test milestones added while checking the money actions.
- **Verification:** `.\mvnw.cmd test` -> **30/30 passed**. `python docs/tools/check_contrast.py --raw-hex` -> 79 pairs, 0 failures, 0 raw literals.
- **Not verified:** a physical phone, a screen reader, performance profiling, a review by someone who has not seen the app, `/health-ui`.
