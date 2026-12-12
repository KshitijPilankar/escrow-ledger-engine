# Milestone Escrow — 7-Day Sprint State (Elephant-Goldfish Model)

**Single Source of Truth:** [architecture.md](architecture.md), [GEMINI.md](GEMINI.md), [db/schema.sql](db/schema.sql)

## Sprint Workflow Rule
- At the end of every Day's sprint, after all tests pass and `PROJECT_STATE.md` is updated, commit all changes and push cleanly to `main` (`origin`: `https://github.com/KshitijPilankar/escrow-ledger-engine.git`). Never commit DB passwords, tokens, or `target/`.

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
- [ ] **Day 3: Ledger, Funding, and Idempotency (JDBC)**
  - `LedgerPoster`, `AccountDao`, `MilestoneDao`, `IdempotencyStore` (pure JDBC sharing `JpaTransactionManager`).
  - `DeadlockRetryAspect` + `POST /api/milestones/{id}/fund` & `cancel`.
  - Invariant & idempotency tests.
- [ ] **Day 4: Submit, Approve, Request Changes, Reclaim**
  - Deliverable upload (`POST /api/milestones/{id}/deliverables`, multipart, 10MB limit, SHA-256) & download.
  - `approve`, `request-changes` (max 2 revisions, +72h dueAt), `reclaim` (48h grace period after `dueAt`).
  - Contract completion transition (`COMPLETED` when all milestones terminal).
- [ ] **Day 5: Auto-Release Job, Disputes, Audit Aspect, Demo Fast-Forward**
  - `AuditAspect` (AOP order: deadlock retry → transaction → audit).
  - `AutoReleaseJob` (every minute, batch 50, separate tx per milestone).
  - `POST /api/milestones/{id}/disputes` & `POST /api/disputes/{id}/resolve` (ARBITRATOR).
  - `DemoController` (`@Profile("dev")`, `POST /api/dev/milestones/{id}/expire`).
- [ ] **Day 6: JSP Screens, Wallet & Ledger/Audit Inspector**
  - Shared JSP header/layout with Tailwind CDN + local fallback in `static/js/`.
  - Login/Register, Dashboard, Contract/Milestone views, Wallet, and Inspector (`/api/inspector/ledger`, `/audit`, `/accounts`, `/health`).
- [ ] **Day 7: Concurrency Stress Tests, API Docs, README & Final Polish**
  - 50 parallel approvals, approve-vs-dispute race x100, parallel idempotency key, two final milestones completing contract, dev-profile 404 check.
  - README, API docs, and full test suite verification.

---

## Day-by-Day Completion Log

### Day 1: Foundation, Migrations, and Auth (Completed)
- **Maven & App Bootstrap:**
  - Created [pom.xml](pom.xml) (Spring Boot `3.4.5`, `<packaging>war</packaging>`, `<java.version>17</java.version>`, Jakarta EE JSP/JSTL deps, JPA, JDBC, AOP, Validation, Flyway + `flyway-mysql`, `mysql-connector-j`, `spring-security-crypto`).
  - Generated Maven Wrapper (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties` using Apache Maven `3.9.9`).
  - Created [EscrowApplication.java](src/main/java/com/example/escrow/EscrowApplication.java) extending `SpringBootServletInitializer` with `@EnableScheduling`.
- **Database, Flyway & Profiles:**
  - Copied `db/schema.sql` to [V1__schema.sql](src/main/resources/db/migration/V1__schema.sql).
  - Configured [application.properties](src/main/resources/application.properties) (`escrow_db` on MySQL 8.4.7 port `3306`, `ddl-auto=validate`, `ESCROW_SESSION` HttpOnly/SameSite=lax cookie, 10MB upload limit, JSP prefix/suffix).
  - Configured [application-test.properties](src/main/resources/application-test.properties) (`escrow_test`, `clean-disabled=false`, scheduler disabled) + [TestFlywayConfig.java](src/main/java/com/example/escrow/config/TestFlywayConfig.java) (`_test` DB catalog safety guard before `flyway.clean()`).
  - Configured [application-dev.properties](src/main/resources/application-dev.properties) + [DevDataSeeder.java](src/main/java/com/example/escrow/dev/DevDataSeeder.java) (`@Profile("dev")`) seeding `admin@escrow.test`, `arbitrator@escrow.test`, `client@escrow.test`, `freelancer@escrow.test`, each with a `WALLET` row in `accounts`.
- **Auth, Security & Error Handling:**
  - [User.java](src/main/java/com/example/escrow/domain/User.java), [UserRole.java](src/main/java/com/example/escrow/domain/UserRole.java), [UserRepository.java](src/main/java/com/example/escrow/domain/UserRepository.java).
  - [AuthService.java](src/main/java/com/example/escrow/service/AuthService.java): BCrypt hashing, `CLIENT`/`FREELANCER` self-registration check, atomic `WALLET` creation in `accounts`.
  - [AuthController.java](src/main/java/com/example/escrow/web/AuthController.java): `POST /api/auth/register`, `/login` (session ID rotation + `SecureRandom` CSRF token), `/logout`, `GET /api/auth/me`.
  - [SessionFilter.java](src/main/java/com/example/escrow/security/SessionFilter.java) & [SecurityConfig.java](src/main/java/com/example/escrow/security/SecurityConfig.java): enforces session auth on `/api/**` and `X-CSRF-Token` validation on state-changing requests.
  - [GlobalExceptionHandler.java](src/main/java/com/example/escrow/web/GlobalExceptionHandler.java), [ApiException.java](src/main/java/com/example/escrow/web/ApiException.java), [ErrorResponse.java](src/main/java/com/example/escrow/web/ErrorResponse.java): `{ "code": "...", "message": "..." }` JSON errors.
- **Verification:**
  - JSP smoke test: [HealthUiController.java](src/main/java/com/example/escrow/web/HealthUiController.java) + [health-ui.jsp](src/main/webapp/WEB-INF/views/health-ui.jsp).
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](src/test/java/com/example/escrow/AuthIntegrationTest.java)): **5/5 tests passed** (`jspHealthUiRendersWithJstl`, `registerCreatesUserAndWalletAccount`, `registerRejectsAdminOrArbitratorRole`, `loginRotatesSessionSetsHttpOnlyCookieAndEnforcesCsrfOnLogout`, `unauthenticatedApiRequestReturns401Json`).
- **Next (Day 2):**
  - Implement Hibernate entities (`Contract`, `Milestone`, `Deliverable`, etc.), `MilestoneStatus`, `TransitionPolicy`, and contract/milestone endpoints (`POST /api/contracts`, `/accept`, `/milestones`, `GET /api/contracts/{id}`) with automatic `ESCROW` account creation per milestone.

### Day 2: Contracts and Milestones (Completed)
- **Domain & Repositories:**
  - [Contract.java](src/main/java/com/example/escrow/domain/Contract.java), [ContractStatus.java](src/main/java/com/example/escrow/domain/ContractStatus.java), [ContractRepository.java](src/main/java/com/example/escrow/domain/ContractRepository.java).
  - [Milestone.java](src/main/java/com/example/escrow/domain/Milestone.java), [MilestoneStatus.java](src/main/java/com/example/escrow/domain/MilestoneStatus.java), [MilestoneRepository.java](src/main/java/com/example/escrow/domain/MilestoneRepository.java).
  - [TransitionPolicy.java](src/main/java/com/example/escrow/domain/TransitionPolicy.java): contract & milestone state transition rules and terminal status check.
- **Service & REST API:**
  - [ContractService.java](src/main/java/com/example/escrow/service/ContractService.java): `createContract` (client-only, freelancer role & non-self validation, starts `DRAFT`), `acceptContract` (assigned freelancer only, `DRAFT -> ACTIVE`), `addMilestone` (contract client only, sequential `seq`, `amountPaise > 0`, atomic `ESCROW` row creation in `accounts`), `getContract` (parties/arbitrator/admin only, ordered milestones), `listContracts` (party-scoped or all for admin/arbitrator).
  - [ContractController.java](src/main/java/com/example/escrow/web/ContractController.java): `POST /api/contracts`, `POST /api/contracts/{id}/accept`, `POST /api/contracts/{id}/milestones`, `GET /api/contracts/{id}`, `GET /api/contracts`.
- **Verification:**
  - Ran `.\mvnw.cmd test` ([AuthIntegrationTest.java](src/test/java/com/example/escrow/AuthIntegrationTest.java) + [ContractIntegrationTest.java](src/test/java/com/example/escrow/ContractIntegrationTest.java)): **7/7 tests passed** (happy path with `ESCROW` account creation + 403/409/422 negative cases).
- **Next (Day 3):**
  - Implement `LedgerPoster`, `AccountDao`, `MilestoneDao`, `IdempotencyStore` (pure JDBC sharing `JpaTransactionManager`), `DeadlockRetryAspect`, and `POST /api/milestones/{id}/fund` & `cancel`.
