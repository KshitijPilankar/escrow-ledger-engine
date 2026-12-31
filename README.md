# Milestone Escrow

[![CI](https://github.com/KshitijPilankar/escrow-ledger-engine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KshitijPilankar/escrow-ledger-engine/actions/workflows/ci.yml)
![Java 17](https://img.shields.io/badge/Java-17-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot 3.4.5](https://img.shields.io/badge/Spring_Boot-3.4.5-6DB33F?logo=springboot&logoColor=white)
![MySQL 8.4](https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white)
![100 tests passing](https://img.shields.io/badge/tests-100_passing-brightgreen)
[![Live demo](https://img.shields.io/badge/live_demo-Railway-0B0D0E?logo=railway&logoColor=white)](https://escrow-ledger-engine-production.up.railway.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A milestone escrow and **double-entry ledger** engine for Indian freelance contracts, written in Advanced Java. The client funds one milestone at a time, the money is held in escrow, and it moves only when the work is approved, the review window expires, the client reclaims it, or a dispute is decided.

**Live app:** https://escrow-ledger-engine-production.up.railway.app (use **Try live demo** to sign in as a client or a freelancer)

Payments run in **Razorpay Test Mode**: no real money is collected or paid out.

<table>
  <tr>
    <td width="50%"><a href="docs/screenshots/01-active-contract.png"><img src="docs/screenshots/01-active-contract.png" alt="Active contract: what is in escrow and what still needs funding"></a><br><sub>Active contract: what is in escrow and what still needs funding</sub></td>
    <td width="50%"><a href="docs/screenshots/02-funds-locked.png"><img src="docs/screenshots/02-funds-locked.png" alt="Funds locked, with the ledger entry on the receipt"></a><br><sub>Funds locked, with the ledger entry on the receipt</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/03-deliverable-review.png"><img src="docs/screenshots/03-deliverable-review.png" alt="Deliverable review before release or auto-release"></a><br><sub>Deliverable review before release or auto-release</sub></td>
    <td width="50%"><a href="docs/screenshots/04-wallet-payout.png"><img src="docs/screenshots/04-wallet-payout.png" alt="Freelancer wallet, released payments and withdrawal"></a><br><sub>Freelancer wallet, released payments and withdrawal</sub></td>
  </tr>
</table>

## Features

- **Contracts and milestones:** a client invites a freelancer by email; the freelancer accepts.
- **Razorpay Checkout funding:** checkout callbacks and webhooks are verified with **HMAC-SHA256**, and each payment is locked into escrow once.
- **Deliverables:** a file (up to 10 MB, SHA-256 stored) or a link, with notes.
- **Review and release:** approve, request changes (at most twice) or open a dispute.
- **72-hour auto-release:** a `@Scheduled` job releases submitted work when the review window expires. 72 hours is the default; each contract can set its own.
- **Wallet withdrawal (test mode):** to a UPI ID or bank account, ₹500 minimum by default. It is recorded in the ledger only; no bank is called.
- **Ledger and audit inspector**, printable receipts, light and dark themes.
- **Sign-in:** password or Google, emailed one-time codes, and code-verified sign-up.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Java 17, Spring Boot 3.4.5 (executable WAR), Spring MVC, Jakarta Servlet filters, Spring AOP, `@Scheduled` |
| Data | MySQL 8.4 (InnoDB), JDBC (`JdbcTemplate`) for money, Spring Data JPA / Hibernate, Flyway V1–V8 |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 (light and dark), served at `/app/` |
| Server-rendered views | JSP + JSTL: `/login`, `/dashboard`, `/inspector`, `/health-ui` |
| Payments | Razorpay Test Mode API, HMAC-SHA256 verification, webhooks |
| Testing and deployment | JUnit 5, GitHub Actions, Docker, Railway |

## Architecture

```mermaid
flowchart LR
  SPA["React SPA"] -->|JSON REST| F
  JSP["JSP + JSTL views"] --> F
  F["Servlet filters<br/>headers, session + CSRF, rate limit"] --> C["Controllers"]
  C --> S["Services<br/>ownership and state rules"]
  J["AutoReleaseJob"] --> S
  S --> DB[("MySQL 8.4")]
  S <--> R["Razorpay API"]
  R -->|signed webhook| C
```

```text
com.example.escrow
  web/          REST controllers, JSP routes, error handler
  service/      contracts, escrow, payments, deliverables, disputes, auth
  domain/       entities, TransitionPolicy (state machine)
  ledger/       LedgerPoster and JDBC DAOs
  payment/      Razorpay client and signature check
  payout/       wallet withdrawals
  idempotency/  safe request retries
  security/     servlet filters, Google sign-in
  aop/          audit and deadlock-retry aspects
  scheduler/    AutoReleaseJob
```

`otp/`, `mail/` and `settings/` hold emailed codes, email sending and user settings; `config/` and `dev/` hold startup configuration and demo data.

## Milestone lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_FUNDING
  PENDING_FUNDING --> FUNDED: payment captured
  PENDING_FUNDING --> CANCELLED: client cancels
  FUNDED --> SUBMITTED: freelancer delivers
  SUBMITTED --> FUNDED: changes requested
  SUBMITTED --> RELEASED: approved or window expired
  FUNDED --> REFUNDED: reclaimed, 48 h after due date
  FUNDED --> DISPUTED
  SUBMITTED --> DISPUTED
  DISPUTED --> RELEASED: arbitrator
  DISPUTED --> REFUNDED: arbitrator
```

| Movement | From | To |
|---|---|---|
| Fund | payment gateway account | milestone escrow |
| Release | milestone escrow | freelancer wallet |
| Refund | milestone escrow | client wallet |
| Payout | wallet | settlement account |

## Money safety

| Guarantee | How |
|---|---|
| No rounding errors | Money is stored as integer paise (`BIGINT`), INR only |
| Books always balance | Every ledger transaction has two entries that sum to zero |
| No double funding or settlement | Unique constraints in the database |
| Retries are safe | An `Idempotency-Key` is saved in the same transaction as the money movement |
| Races have one winner | `READ COMMITTED` with `SELECT ... FOR UPDATE`, locking contract, milestone, then accounts |
| History cannot be edited | Database triggers make ledger and audit rows append-only |
| Deadlocks recover | An AOP aspect retries the whole transaction, at most 3 attempts |

## Tests

**100 JUnit 5 tests, 0 failures, 0 errors, 0 skipped** (verified 2026-12-31), run against a real MySQL database. GitHub Actions runs them on every push and pull request to `main`.

| Area | Tests |
|---|---|
| Authentication, Google sign-in, email codes, onboarding | 30 |
| Contracts, deliverables, milestone lifecycle | 19 |
| Security and production hardening | 16 |
| Razorpay payments, settings, payouts | 14 |
| Disputes, audit, JSP and UI APIs, demo data | 12 |
| Funding, ledger invariants, concurrency stress | 9 |

Concurrency and idempotency cases include:

- 50 parallel approvals produce exactly one release.
- 100 rounds of approve against dispute always have exactly one winner.
- 20 parallel funding calls with one key move money once.
- A checkout callback racing its webhook funds once.
- A retried withdrawal pays once.

## Run locally

### Quick start with Docker Compose

With Docker running, one command starts MySQL 8.4 and the app:

```powershell
docker compose up --build
```

Open http://localhost:8080 and use **Try live demo** or a demo account below. It runs the `dev` profile with simulated funding and is reachable from your machine only. Optional keys and ports go in a `.env` file: see [`.env.example`](.env.example). `docker compose down -v` stops it and deletes its data.

### Without Docker

**You need:** JDK 17 or newer and MySQL 8.4 on port 3306 (not MariaDB), with `max_allowed_packet` above 10 MB. Node 20.19+ or 22.12+ is needed only to change the frontend.

```powershell
mysql -u root -e "CREATE DATABASE escrow_db; CREATE DATABASE escrow_test;"
```

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Open http://localhost:8080. Flyway creates the tables, and the `dev` profile adds demo data. With no Razorpay keys set, funding is simulated.

```powershell
.\mvnw.cmd test
```

The tests wipe and rebuild `escrow_test`.

Database settings default to `root` with a blank password. Override them with `DB_URL`, `DB_USER`, `DB_PASSWORD`, and `TEST_DB_URL`, `TEST_DB_USER`, `TEST_DB_PASSWORD` for tests.

**Frontend development** (with the backend running, then open http://localhost:5173/app/):

```powershell
cd frontend
```

```powershell
npm install
```

```powershell
npm run dev
```

`npm run build` writes into `src/main/resources/static/app`. That output is committed, so the Java build does not need Node.

### Demo accounts (`dev` profile only)

| Role | Email | Password |
|---|---|---|
| Client | `client@escrow.test` | `Client@1234` |
| Freelancer | `freelancer@escrow.test` | `Freelancer@1234` |
| Arbitrator | `arbitrator@escrow.test` | `Arbitrator@1234` |
| Admin | `admin@escrow.test` | `Admin@1234` |

These passwords are public. Never run a public site on the `dev` profile.

## Deploy to Railway

Railway builds the `Dockerfile`, which starts the app with the `prod` profile. Add a MySQL service, then set these variables on the app service:

| Variable | Purpose |
|---|---|
| `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD` | Required. The URL must start with `jdbc:mysql://` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Required. Use test-mode keys (`rzp_test_...`) |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL` | Emailed codes; without them password sign-up cannot complete |
| `ESCROW_ENCRYPTION_KEY` | Needed to save bank account details |
| `ESCROW_DEMO_LOGIN=true` | Shows **Try live demo** |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |

In the Razorpay dashboard, keep automatic capture on and add a webhook at `https://<your-host>/api/webhooks/razorpay` for `payment.captured`, `order.paid`, `payment.failed` and `refund.processed`.

## REST API

JSON over a session cookie. State-changing calls need an `X-CSRF-Token` header once signed in; the webhook is authenticated by its signature instead. Milestone actions, Razorpay orders and withdrawals also need an `Idempotency-Key` header.

| Area | Endpoints |
|---|---|
| Auth | `/api/auth/register`, `/login`, `/logout`, `/me`, `/otp/request`, `/otp/login`, `/password/reset`, `/password/change`, `/demo` |
| Contracts | `/api/contracts`, `/{id}`, `/{id}/accept`, `/{id}/milestones` |
| Milestones | `/api/milestones/{id}/fund` (simulated mode), `/cancel`, `/deliverables`, `/approve`, `/request-changes`, `/reclaim`, `/disputes` |
| Payments | `/api/payments/razorpay/config`, `/order`, `/verify`; `/api/webhooks/razorpay` |
| Disputes | `/api/disputes`, `/{id}/resolve` |
| Money | `/api/wallet`, `/api/wallet/entries`, `/api/payouts`, `/api/payouts/withdraw` |
| Other | `/api/deliverables/{id}/download`, `/api/settings`, `/api/inspector/{ledger,audit,accounts,health}` |

## Limitations

- Test mode only. Real escrow needs real payouts and Razorpay and regulatory clearance.
- Refunds and reclaims credit the in-app wallet, not the original payment method.
- A dispute sends the full amount to one side. Only the `dev` profile seeds an arbitrator.
- All funding passes through one gateway account, so fundings are processed one at a time.

## Team

SY B.Sc. Computer Science (Semester IV), Advanced Java Project, 2026–2027  
Guru Nanak Khalsa College of Arts, Science and Commerce (Autonomous), Mumbai

**Guided by:** Prof. Sunita Rai

- Mukesh Jaiswar
- Kshitij Pilankar
- Amey Pingle
- Ganesh Shetty
- Ishan Kadam

## License

[MIT](LICENSE)
