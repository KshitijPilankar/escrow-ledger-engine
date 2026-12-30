# Milestone Escrow: API contract for the React frontend

Source of truth: the Spring Boot controllers in `src/main/java/com/example/escrow/web/` and
`dev/`, the `SessionFilter`, `IdempotentExecutor`, and the legacy client
`src/main/resources/static/js/api.js`. Audited on branch `feat/react-fintech-ui` (cut from `main`
at `7905fd9`). Nothing here changes the backend; it records what the backend already does.

---

## 1. Transport rules

| Rule | Detail |
|---|---|
| Base path | Every endpoint lives under `/api/`. No context path in dev (`server.servlet.context-path` is unset). |
| Format | JSON in, JSON out (`Content-Type: application/json`), except the deliverable upload (multipart) and download (binary). |
| Money | Always integer **paise** (`long`). ₹1.00 = `100`. Never floats. Display with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` on `paise / 100`. |
| Time | `java.time.Instant` serialised by Jackson as ISO-8601 UTC strings, e.g. `"2026-12-17T08:30:00.123456Z"` (micro-second precision from MySQL `DATETIME(6)`). Request `dueAt` must be ISO-8601 too and in the future. |
| IDs | `long` numbers. The UI never shows a raw id; it resolves names through the name book (see §6). |
| Enums | Sent and received as their constant names (`"CLIENT"`, `"FUNDED"` …). |

### Enums

```
UserRole        CLIENT | FREELANCER | ARBITRATOR | ADMIN
ContractStatus  DRAFT | ACTIVE | COMPLETED | CANCELLED
MilestoneStatus PENDING_FUNDING | FUNDED | SUBMITTED | DISPUTED | RELEASED | REFUNDED | CANCELLED
DisputeStatus   OPEN | RESOLVED            (string column, not a Java enum)
Resolution      RELEASE | REFUND           (string column)
LedgerTxType    FUND | RELEASE | REFUND
AccountType     EXTERNAL | WALLET | ESCROW
```

### Milestone state machine (`TransitionPolicy`)

```
PENDING_FUNDING → FUNDED | CANCELLED
FUNDED          → SUBMITTED | REFUNDED (reclaim after due+48h) | DISPUTED
SUBMITTED       → FUNDED (request changes, max 2) | RELEASED (approve / auto-release) | DISPUTED
DISPUTED        → RELEASED | REFUNDED (arbitrator)
RELEASED, REFUNDED, CANCELLED are terminal
```

Contract: `DRAFT → ACTIVE (freelancer accepts) | CANCELLED`, `ACTIVE → COMPLETED (all milestones terminal) | CANCELLED`.
Default review window: **72 h** (`reviewWindowHours` optional on create). Reclaim grace: **48 h** after `dueAt`.

---

## 2. Session and CSRF

**Session cookie**

- Name `ESCROW_SESSION`, `HttpOnly`, `SameSite=Lax`, no `Secure` flag in dev.
- Created by `POST /api/auth/login`, `POST /api/auth/otp/login`, the demo sign-in and Google. Login **invalidates any existing session first** (fixation
  defence), so every login issues a new cookie *and* a new CSRF token.
- `fetch` must send it: `credentials: 'same-origin'` (the SPA is same-origin in prod, and the Vite
  dev proxy keeps it same-origin in dev).
- All tabs share the one cookie. A login or logout in one tab silently kills the CSRF token held by
  every other tab → cross-tab sync is required (see §7).

**CSRF (`SessionFilter`, applies to `/api/**` only)**

| Path | Session needed | CSRF needed |
|---|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | no | no |
| `POST /api/auth/otp/request`, `POST /api/auth/otp/login`, `POST /api/auth/password/reset` | no | no |
| `POST /api/auth/logout` | no | only if a session with a user exists |
| any other `/api/**` GET | yes → else `401 UNAUTHORIZED` | no |
| any other `/api/**` POST/PUT/PATCH/DELETE | yes → else `401` | yes → else `403 CSRF_INVALID` |

- Header: **`X-CSRF-Token: <token>`** (fallback: form/query param `_csrf`, multipart uploads may use
  either; the header works for multipart too).
- The token is a 32-byte URL-safe base64 string (43 chars, no padding), stored in the session.
- Where to get it: the `csrfToken` field of `POST /api/auth/login` (also echoed in the
  `X-CSRF-Token` response header) and of `GET /api/auth/me`. **`/me` is the refresh path**: after a
  `403 CSRF_INVALID`, call `/me`; if it returns 200 the session is alive with a new token (another tab
  logged in), if 401 the user is signed out.
- Compared in constant time; there is no token rotation except on login.

---

### Email codes and passwords

| Endpoint | Body | Success | Errors |
|---|---|---|---|
| `POST /api/auth/otp/request` | `email`, `purpose` (`LOGIN` \| `PASSWORD_RESET` \| `REGISTER`) | `200`, the same message whether or not the account exists | `429` |
| `POST /api/auth/register` | `email`, `password`, `fullName`, `role`, `otp` from a `REGISTER` request | `201` | `401 INVALID_OTP`, `409 EMAIL_EXISTS`, `422`, `429` |
| `POST /api/auth/otp/login` | `email`, `otp` | `200`, same body and cookie as `/login` | `401 INVALID_OTP`, `429` |
| `POST /api/auth/password/reset` | `email`, `otp`, `newPassword` (8-72) | `200`; every session of the account ends | `401 INVALID_OTP`, `422`, `429` |
| `POST /api/auth/password/change` | `currentPassword`, `newPassword` (8-72) | `200`; other sessions end | `422 WRONG_PASSWORD`, `422 PASSWORD_UNCHANGED`, `429` |

Codes are 6 digits, last 5 minutes, allow 5 attempts, and only the newest works. A resend within 60 s, or a
sixth in an hour, is silently not sent.

---

## 3. Idempotency-Key

Required (`422 MISSING_IDEMPOTENCY_KEY` without it) on every money/state write:

```
POST /api/milestones/{id}/fund | cancel | approve | request-changes | reclaim | deliverables
POST /api/milestones/{id}/disputes
POST /api/disputes/{id}/resolve
```

**Not** used by: auth endpoints, `POST /api/contracts`, `POST /api/contracts/{id}/accept`,
`POST /api/contracts/{id}/milestones`, `POST /api/dev/milestones/{id}/expire`. Sending one there is
harmless (ignored).

- Header: `Idempotency-Key: <string ≤ 64 chars>` (trimmed). Use `crypto.randomUUID()` (36 chars).
- Scope: unique per **(user, key)**. The server hashes `operation:targetId:rawBody` (for uploads:
  `name:contentType:sha256(file)`).
- Same key + same request → the stored response is replayed with its original status and body.
- Same key + different request → `422 IDEMPOTENCY_CONFLICT`.
- Same key while the first is still running → `409 IDEMPOTENCY_IN_PROGRESS`.
- **Client rule:** generate one key per *user intent* and reuse it on retry of that intent (network
  failure, 5xx). Generate a fresh key for a new click. Body-less actions should still send `{}` or no
  body consistently, because the raw body is part of the hash.

---

## 4. Error shape

Every error, from the filter or a controller, is:

```json
{ "code": "STABLE_MACHINE_CODE", "message": "Human readable detail" }
```

| HTTP | Codes |
|---|---|
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`, `CSRF_INVALID` |
| 404 | `NOT_FOUND`, `CONTRACT_NOT_FOUND`, `MILESTONE_NOT_FOUND`, `DELIVERABLE_NOT_FOUND`, `DISPUTE_NOT_FOUND`, `ACCOUNT_NOT_FOUND`, `WALLET_NOT_FOUND`, `ESCROW_NOT_FOUND` |
| 409 | `EMAIL_EXISTS`, `INVALID_TRANSITION`, `MAX_REVISIONS_REACHED`, `REVIEW_WINDOW_EXPIRED`, `GRACE_PERIOD_ACTIVE`, `DISPUTE_ALREADY_OPEN`, `DISPUTE_ALREADY_RESOLVED`, `IDEMPOTENCY_IN_PROGRESS`, `IDEMPOTENCY_CONFLICT` (retry exhausted) |
| 422 | `VALIDATION_ERROR` (Bean Validation messages joined by `"; "`), `INVALID_JSON`, `INVALID_INPUT`, `INVALID_ROLE`, `INVALID_AMOUNT`, `SELF_CONTRACT`, `FREELANCER_NOT_FOUND`, `INVALID_FREELANCER`, `INVALID_FILE`, `FILE_TOO_LARGE`, `MISSING_IDEMPOTENCY_KEY`, `INVALID_IDEMPOTENCY_KEY`, `IDEMPOTENCY_CONFLICT` |
| 500 | `INTERNAL_ERROR` |

The legacy client maps these to plain-language copy (`FRIENDLY` table in `api.js`); `src/lib/api.ts`
carries the same table. Show `message` from the server only for `VALIDATION_ERROR`, `INVALID_INPUT`
and `GRACE_PERIOD_ACTIVE`.

---

## 5. Endpoints

Type names refer to §5.9. "Role" lists who the service allows; others get `403 FORBIDDEN`.

### 5.1 Auth: `/api/auth`

| Method & path | Body | Success | Notes |
|---|---|---|---|
| `POST /register` | `{ email, password (8–72), fullName (≤120), role: UserRole }` | `201 UserSummary` | Does **not** log in. `409 EMAIL_EXISTS`. |
| `POST /login` | `{ email, password }` | `200 LoginResponse` + `Set-Cookie: ESCROW_SESSION` + header `X-CSRF-Token` | `401 INVALID_CREDENTIALS`. Rotates session. |
| `POST /logout` | none | `200 { "status": "logged_out" }` | Needs CSRF if signed in. Idempotent. |
| `POST /onboarding/role` | `{ role: "CLIENT" \| "FREELANCER" }` | `200 LoginResponse` | New Google accounts only, once. `400 INVALID_ROLE`, `409 ROLE_ALREADY_SELECTED`. Until then every non-auth endpoint answers `403 ROLE_SELECTION_REQUIRED`. |
| `GET /me` | – | `200 LoginResponse` (includes current `csrfToken`) | `401` when signed out. Use on app boot. |

```ts
UserSummary   = { id: number; email: string; fullName: string; role: UserRole }
LoginResponse = UserSummary & { csrfToken: string, needsRoleSelection: boolean }
```

### 5.2 Contracts: `/api/contracts`

| Method & path | Body | Success | Role |
|---|---|---|---|
| `GET /` | – | `200 ContractSummary[]` (newest first) | ADMIN, ARBITRATOR: all; CLIENT/FREELANCER: own |
| `POST /` | `{ freelancerEmail, title (≤160), reviewWindowHours?: number>0 }` | `201 ContractSummary` (status `DRAFT`) | CLIENT |
| `GET /{id}` | – | `200 ContractDetail` | parties, ADMIN, ARBITRATOR |
| `POST /{id}/accept` | none | `200 ContractSummary` (status `ACTIVE`) | the contract's FREELANCER |
| `POST /{id}/milestones` | `{ title (≤160), description?, amountPaise: >0, dueAt: ISO future }` | `201 MilestoneDto` (status `PENDING_FUNDING`) | the contract's CLIENT |

### 5.3 Milestone actions: `/api/milestones/{id}/…` (all need `Idempotency-Key`)

| Action | Body | Success | Role / precondition |
|---|---|---|---|
| `POST fund` | `{}` or none | `200 MilestoneDto` → `FUNDED` | CLIENT; debits client wallet into escrow |
| `POST cancel` | `{}` or none | `200 MilestoneDto` → `CANCELLED` | CLIENT; only `PENDING_FUNDING` |
| `POST deliverables` | multipart: **`file`** (1 B – 10 MB) and/or **`deliverableUrl`** (http/https, ≤500), optional `submissionNotes` (≤2000). `422 EMPTY_SUBMISSION` / `INVALID_URL` / `NOTES_TOO_LONG`. Milestone and dispute responses carry `deliverableUrl`, `submissionNotes`; `latestDeliverableName` etc. are null for a link-only delivery | `201 DeliverableDto` → `SUBMITTED`, sets `reviewDeadline` | FREELANCER; `FUNDED` |
| `POST approve` | `{}` or none | `200 MilestoneDto` → `RELEASED` | CLIENT; `SUBMITTED` |
| `POST request-changes` | `{}` or none | `200 MilestoneDto` → `FUNDED`, `revisionCount+1` | CLIENT; `SUBMITTED`; `409 MAX_REVISIONS_REACHED` at 2 |
| `POST reclaim` | `{}` or none | `200 MilestoneDto` → `REFUNDED` | CLIENT; `FUNDED` and now > `dueAt + 48h` else `409 GRACE_PERIOD_ACTIVE` |

### 5.4 Disputes

| Method & path | Body | Success | Role |
|---|---|---|---|
| `GET /api/disputes` | – | `200 OpenDisputeView[]` (open queue) | ARBITRATOR, ADMIN |
| `GET /api/milestones/{id}/disputes` | – | `200 MilestoneDisputeView[]` | parties, ARBITRATOR, ADMIN |
| `POST /api/milestones/{id}/disputes` | `{ reason: string }` + Idempotency-Key | `201 DisputeRow`; milestone → `DISPUTED` | CLIENT or FREELANCER of the contract; `409 REVIEW_WINDOW_EXPIRED`, `DISPUTE_ALREADY_OPEN` |
| `POST /api/disputes/{id}/resolve` | `{ resolution: "RELEASE"\|"REFUND", notes?: string }` + Idempotency-Key | `200 DisputeRow`; milestone → `RELEASED`/`REFUNDED` | ARBITRATOR |

### 5.5 Deliverables

| Method & path | Success |
|---|---|
| `GET /api/deliverables/{id}/download` | `200` binary, `Content-Disposition: attachment; filename*=UTF-8''…`, `X-Content-Type-Options: nosniff`. Parties, ARBITRATOR, ADMIN. Use a plain `<a href>` (cookie is sent) or `fetch` → blob. |

### 5.6 Wallet: `/api/wallet`

| Method & path | Success |
|---|---|
| `GET /api/wallet` | `200 WalletSummary` |
| `GET /api/wallet/entries` | `200 WalletEntryRow[]` (newest first by `created_at`, then id) |

### 5.7 Inspector: `/api/inspector` (ARBITRATOR → 403 on all)

| Method & path | Success | Scope |
|---|---|---|
| `GET /ledger` | `200 LedgerViewRow[]` | ADMIN all; CLIENT/FREELANCER own |
| `GET /audit` | `200 AuditViewRow[]` | ADMIN all; CLIENT/FREELANCER own |
| `GET /accounts` | `200 AccountRow[]` | ADMIN all; CLIENT/FREELANCER own |
| `GET /health` | `200 HealthStatus` | ADMIN only |

### 5.8 Dev profile only (`@Profile("dev")`, 404 otherwise)

| Method & path | Body | Success | Role |
|---|---|---|---|
| `POST /api/dev/milestones/{id}/expire` | `{ deadline: "REVIEW" \| "DUE" }` | `200 MilestoneDto` | ADMIN. `REVIEW` needs `SUBMITTED` and immediately runs the auto-release batch; `DUE` needs `FUNDED` and pushes `dueAt` back past the 48 h grace. No Idempotency-Key. |

There is no `DevController` class; the dev surface is `DemoController` (above),
`UiKitController` (`GET /dev/ui-kit`, a JSP page) and `DevDataSeeder`.

### 5.9 Response types

```ts
type Instant = string; // ISO-8601 UTC

ContractSummary = {
  id; clientId; clientName; freelancerId; freelancerName; title;
  status: ContractStatus; reviewWindowHours: number; createdAt: Instant
}
ContractDetail = ContractSummary & { milestones: MilestoneResponse[] }

MilestoneDto = {
  id; contractId; seq: number; title; description: string | null;
  status: MilestoneStatus; amountPaise: number; dueAt: Instant;
  reviewDeadline: Instant | null; revisionCount: number; createdAt: Instant
}
MilestoneResponse = MilestoneDto & {          // only inside ContractDetail
  latestDeliverableId: number | null; latestDeliverableName: string | null;
  latestDeliverableSizeBytes: number | null; latestDeliverableContentType: string | null;
  latestDeliverableSha256: string | null /* hex */; latestDeliverableUploadedAt: Instant | null;
  latestDisputeStatus: "OPEN" | "RESOLVED" | null
}

DeliverableDto = {
  id; milestoneId; uploadedBy; fileName; contentType; sizeBytes: number;
  sha256: string /* hex */; uploadedAt: Instant;
  milestoneStatus: MilestoneStatus; reviewDeadline: Instant | null
}

DisputeRow = {
  id; milestoneId; openedBy; reason; status: "OPEN" | "RESOLVED";
  resolution: "RELEASE" | "REFUND" | null; resolvedBy: number | null;
  notes: string | null; openedAt: Instant; resolvedAt: Instant | null
}
OpenDisputeView = {
  id; milestoneId; milestoneTitle; milestoneStatus; amountPaise; contractId; contractTitle;
  clientName; freelancerName; openedBy; openedByName; reason; openedAt: Instant;
  latestDeliverable* (same six fields as MilestoneResponse)
}
MilestoneDisputeView = {
  id; milestoneId; status; reason; resolution | null; notes | null;
  openedBy; openedByName; openedAt; resolvedBy | null; resolvedByName | null; resolvedAt | null;
  latestDeliverable* (same six fields)
}

WalletSummary = { accountId; userId; balancePaise: number }
WalletEntryRow = {
  transactionId; transactionType: LedgerTxType; milestoneId; milestoneTitle;
  amountPaise: number /* signed ledger entry: negative = out of this wallet, positive = in */; actorId: number | null; createdAt: Instant
}

LedgerViewRow = {
  transactionId; type: LedgerTxType; milestoneId; milestoneTitle; contractId;
  debitAccountId; debitAccountType: AccountType; creditAccountId; creditAccountType: AccountType;
  amountPaise; actorId: number | null; createdAt: Instant
}
AuditViewRow = {
  id; actorId: number | null; action: string; entityType: string; entityId: number;
  fromStatus: string | null; toStatus: string | null; createdAt: Instant
}
AccountRow  = { id; type: AccountType; userId: number | null; milestoneId: number | null; balancePaise }
HealthStatus = { unbalancedTransactions: number; mismatchedAccounts: number; healthy: boolean }
```

`actorId: null` means the platform itself (auto-release scheduler).

---

## 6. Name book (ids → names)

The API returns ids in many rows (`actorId`, `openedBy`, `milestoneId` …) but names only in some.
The legacy UI builds a client-side map and never prints a raw id:

- Users: from `ContractSummary.clientName/freelancerName`, `OpenDisputeView.*Name`,
  `MilestoneDisputeView.openedByName/resolvedByName`, and the signed-in user (`"You"`).
- Contracts: `GET /api/contracts`.
- Milestones: `GET /api/contracts/{id}` for each contract (fan-out, concurrency 6, cached), plus any
  row that carries `milestoneTitle`.
- Fallbacks: `null` actor → "Platform"; unknown user → "Another member".

`src/lib/api.ts` exports the same `nameBook`.

---

## 7. Cross-tab session sync

The legacy JSP pages publish on **`BroadcastChannel('escrow-session')`** with a `localStorage`
fallback under the same key. Message:

```ts
{ from: string /* per-tab uuid */, userId: number | null, name: string, role: UserRole | "", at: number }
```

`userId: null` = signed out. A tab that receives a message for a *different* user (or sign-out) locks
writes and asks the user to reload. The React app uses the **same channel and shape**, so JSP tabs
and React tabs stay in step during the migration. On `visibilitychange` → visible, re-check `/me`.

---

## 8. Dev profile seeded credentials

`DevDataSeeder` (`@Profile("dev")`, `seedUserIfMissing`) creates, on startup:

| Role | Email | Password | Name |
|---|---|---|---|
| ADMIN | `admin@escrow.test` | `Admin@1234` | Platform Admin |
| ARBITRATOR | `arbitrator@escrow.test` | `Arbitrator@1234` | Rohan Kulkarni |
| CLIENT | `client@escrow.test` | `Client@1234` | Aarav Mehta |
| FREELANCER | `freelancer@escrow.test` | `Freelancer@1234` | Priya Nair |

These are local test accounts only (the `.test` TLD is reserved). Run with
`.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"`.

---

## 9. How the SPA is served

| Mode | URL | How |
|---|---|---|
| Dev (HMR) | `http://localhost:5173/app/` | `npm run dev` in `frontend/`; Vite proxies `/api` → `http://localhost:8080` so the cookie stays same-origin. Spring must be running. |
| Prod | `http://localhost:8080/app/` | `npm run build` writes to `src/main/resources/static/app/`; Spring serves the assets statically and `SpaForwardController` forwards `/app`, `/app/` and extension-less deep links (up to 4 segments) to `/app/index.html`. |

`/` redirects to `/app/`. The JSP routes (`/login`, `/register`, `/dashboard`, `/inspector`, `/health-ui`, `/dev/ui-kit`)
are untouched and keep working side by side.

## Settings and payouts

All need a session; writes need `X-CSRF-Token`.

- `GET /api/settings` — the caller's settings; `updatedAt: null` until the first save. The bank account
  is only ever `bankAccountLast4` + `hasBankAccount`.
- `PUT /api/settings` — full replacement. `bankAccountNumber: null` keeps the saved number. Bad PAN,
  GSTIN, IFSC, UPI, PIN or phone: `422 VALIDATION_ERROR`. No `ESCROW_ENCRYPTION_KEY` on the server and a
  number sent: `503 BANK_STORAGE_UNAVAILABLE`.
- `DELETE /api/settings` — back to defaults.
- `GET /api/payouts` — `{ balancePaise, thresholdPaise, destination, payouts[] }`.
- `POST /api/payouts/withdraw` `{ amountPaise }` + `Idempotency-Key` — `409 PAYOUT_METHOD_MISSING`,
  `422 BELOW_THRESHOLD`, `409 INSUFFICIENT_BALANCE`, `409 PAYOUTS_UNAVAILABLE` (live Razorpay keys).

Ledger and wallet rows can now be `PAYOUT`: `milestoneId` and `contractId` are null,
`payoutReference` is set, and `payoutDestination` is filled only for the owner's own rows.
`GET /api/payments/razorpay/config` is public.
