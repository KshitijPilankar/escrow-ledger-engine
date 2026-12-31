# Data Schemas: Milestone Escrow

Database DDL: [db/schema.sql](../../db/schema.sql). Behaviour and business rules: [architecture.md](../architecture.md).

## Tables

| Table | Holds |
|---|---|
| users | Login and role |
| contracts | One client, one freelancer |
| milestones | Amount, status, deadlines |
| deliverables | Uploaded files (BLOB) |
| disputes | Reason and arbitrator decision |
| accounts | Gateway, wallet and escrow balances |
| ledger_transactions / ledger_entries | Append-only double-entry history |
| idempotency_keys | Stored responses for safe retries |
| audit_log | Who changed which status, and when |

## Invariants

1. Money is an integer number of paise. Times are UTC.
2. The entries of each ledger transaction sum to zero.
3. Each account balance equals the sum of its entries.
4. A milestone is funded at most once and settled at most once.
5. Ledger and audit rows are never updated or deleted.

The database enforces 4 and 5. Invariants 2 and 3 are the application's job and are checked by tests.

## API

JSON over HTTP, session cookie. POSTs marked * require an `Idempotency-Key` header and a CSRF token; all other POSTs require the token.

| Method and path | Who |
|---|---|
| POST /api/auth/register, /login, /logout | anyone |
| POST /api/contracts | client |
| POST /api/contracts/{id}/accept | that freelancer |
| POST /api/contracts/{id}/milestones | that client |
| GET /api/contracts/{id} | either party |
| POST /api/milestones/{id}/fund * | client |
| POST /api/milestones/{id}/cancel * | client |
| POST /api/milestones/{id}/deliverables * (multipart) | freelancer |
| POST /api/milestones/{id}/approve * | client |
| POST /api/milestones/{id}/request-changes * | client |
| POST /api/milestones/{id}/reclaim * | client |
| POST /api/milestones/{id}/disputes * | either party |
| GET /api/milestones/{id}/disputes | either party, arbitrator, admin |
| POST /api/disputes/{id}/resolve * | arbitrator |
| GET /api/wallet, /api/wallet/entries | owner |
| GET /api/inspector/ledger, /audit, /accounts | admin (all), parties (own contracts) |
| GET /api/inspector/health | admin |
| POST /api/dev/milestones/{id}/expire (dev profile only) | admin |

## Payloads

Create contract:

```json
{ "freelancerEmail": "dev@example.test", "title": "Landing page", "reviewWindowHours": 72 }
```

Add milestone:

```json
{ "title": "Wireframes", "description": "Five screens", "amountPaise": 500000, "dueAt": "2027-01-15T12:00:00Z" }
```

Open a dispute / resolve it:

```json
{ "reason": "Two of five screens are missing" }
```

```json
{ "resolution": "REFUND", "notes": "Deliverable incomplete" }
```

Demo fast-forward (`REVIEW` or `DUE`):

```json
{ "deadline": "REVIEW" }
```

Milestone response:

```json
{ "id": 42, "contractId": 7, "status": "SUBMITTED", "amountPaise": 500000,
  "reviewDeadline": "2027-01-18T09:30:00Z", "revisionCount": 0 }
```

Error response:

```json
{ "code": "INVALID_TRANSITION", "message": "Milestone is already RELEASED" }
```

| HTTP | Meaning |
|---|---|
| 401 / 403 | Not logged in / not yours |
| 409 | Status does not allow this action |
| 422 | Invalid input, or an idempotency key reused with a different request |
