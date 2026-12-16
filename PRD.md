# PRD: Milestone Escrow (UI redesign, Stages 1 and 2)

Status: **Stages 1 and 2 approved 2026-12-16. Stages 3 to 6 done 2026-12-16.** Written 2026-12-15. Scope is the user interface only. The ledger, concurrency, services and all 30 tests are fixed (see "Hard constraints").

Companion documents: [`docs/screens/landing.md`](docs/screens/landing.md), [`auth.md`](docs/screens/auth.md), [`dashboard.md`](docs/screens/dashboard.md), [`inspector.md`](docs/screens/inspector.md), [`docs/DESIGN_REFS.md`](docs/DESIGN_REFS.md), [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).

## 1. Problem

When a freelancer and a client have not worked together before, somebody has to go first.

- If the freelancer works first, they risk delivering and not being paid.
- If the client pays first, they risk paying and getting nothing.
- Both sides then argue over screenshots and chat messages, and neither can prove where the money is.

Milestone Escrow removes the standoff. The client locks the money for one milestone before work starts. The freelancer delivers. The money is released on approval, on a timer if the client goes silent, or by an arbitrator if they disagree. Every movement is a double-entry ledger row that both sides can read.

Today the engine does this correctly (30 tests, including races between real threads). The interface does not yet make it obvious: there is no landing page, screens show database identifiers, and a multi-role demo is slow to drive.

## 2. Users

| User | Who they are | What they fear | Surface |
|---|---|---|---|
| **Client** | Small business owner or startup founder in India hiring a freelancer for a defined piece of work (₹5,000 to ₹5,00,000) | Paying for work that never arrives | Desktop first, phone for approvals |
| **Freelancer** | Designer, developer or writer delivering in milestones | Delivering and being ghosted | Desktop, phone to check payment |
| **Arbitrator** | Neutral person who decides disputes | Being seen as taking a side | Desktop |
| **Admin** (dev only) | Presenter driving a demo | A demo that stalls on login or a stale tab | Desktop, projector |
| **Examiner** (current real audience) | Viva examiner reading the books | Not being able to tell the books balance | Laptop or projector, possibly offline |

Best-fit customer (positioning): an Indian freelancer or small client who is about to start a milestone-based project with someone new, and who has been burned or fears being burned.
Negative fit: marketplaces that need card payments across borders, large enterprises with procurement departments, anyone needing a licensed escrow bank (the gateway is simulated).

## 3. Jobs to be done

1. **Client:** "When I hire someone new, let me start without sending money I cannot get back, and release it only for work I accept."
2. **Freelancer:** "When I start work, show me the money is already locked, and make sure I get paid even if the client goes quiet."
3. **Either side:** "When we disagree, let a neutral person decide quickly, with the evidence in one place."
4. **Examiner:** "Show me the books balance, live, and let me trace any rupee."

## 4. Positioning (Obviously Awesome)

| Component | Answer |
|---|---|
| Competitive alternatives | (1) Pay half upfront by UPI or bank transfer and hope. (2) Chat, screenshots and a spreadsheet of who owes what. (3) A freelance marketplace's escrow, which hides the ledger and charges a cut. (4) A lawyer-drafted contract nobody enforces for a ₹40,000 job. (5) Do nothing: work free first, or skip the project. |
| Unique attributes (only verified ones) | Escrow per milestone, not per project. A double-entry ledger whose invariants are enforced by the database. A live inspector where both sides read the same ledger. Automatic release when the review window ends. Arbitrated resolution with the full amount going to one side. Retries that cannot double-pay (idempotency). INR to the paise. An append-only audit trail. |
| Value themes | **Nobody has to trust anybody first** (money is locked before work starts). **Nobody gets stuck** (timer release and an arbitrator). **Everybody can check** (the same ledger, live). |
| Best-fit customers | See section 2. |
| Market category | **Milestone escrow for freelance work** (a subcategory of payment protection). Chosen over "fintech platform" because visitors understand "escrow" in 5 seconds and "milestone" narrows it to project work. |
| Relevant trend | Freelance and project-based work in India is growing, and UPI makes paying instantly easy but not reversible. Stated as context only; no statistic is claimed. |
| Positioning statement | *For freelancers and the clients who hire them in India, Milestone Escrow is the milestone payment-protection service that locks the money before work starts and lets both sides watch it move.* |
| Key proof points | 50 simultaneous approvals pay out exactly once (stress test). Ledger entries always sum to zero (database constraint plus tests). Every state change writes an audit row. All checkable in the live inspector. |

**Honesty constraints for all copy.** The payment gateway is simulated. No page may claim real money moves, real customers, real testimonials, real partner banks or real transaction volume. The footer and hero small print say "Simulated payment gateway". Examples on the landing page are labelled "Example".

Self-score on the positioning rubric: **7 of 10** today (alternatives, attributes, value themes and category are clear; best-fit is inferred from the build, not from customer interviews, and proof points are test results rather than customer evidence). To reach 9 or 10 needs real freelancer and client interviews and one case study, which are outside this project.

## 5. Messaging (StoryBrand SB7)

| Element | Landing copy basis |
|---|---|
| Character (one desire) | "You want to get paid for finished work" (freelancer) and "you want to pay only for work you get" (client). One headline carries both. |
| Problem | External: someone has to pay or work first. Internal: you feel anxious about being ghosted, or awkward asking for money upfront. Philosophical: honest work should not depend on trusting a stranger. Villain: **the pay-first or work-first standoff**. |
| Guide | Empathy: "You have delivered and waited. Or paid and chased." Authority: stress-tested ledger, live inspector, audit trail (facts, not logos). |
| Plan | Process plan, 3 steps: **Lock, Deliver, Release.** Agreement plan: money only moves with a recorded reason; auto-release after the review window; an arbitrator if you disagree. |
| Call to action | Direct: **Start a protected payment** (goes to Create account). Transitional: **See how it works** (scrolls to the 3 steps). One solid button per screen. |
| Failure | "Without protection: weeks chasing an invoice, or paying ₹40,000 for work that never arrives." |
| Success | "Work delivered, money released, and a receipt both sides can read." |
| One-liner | We help freelancers and clients who are afraid of being burned by a new partner lock the payment before work starts, so both can do the work and get on with their lives. |

Hero headline (5-second test): **Get paid for the work you finish. Pay only for the work you get.**

## 6. Scope

### In scope (this redesign)

1. New public landing page at `/`: problem in 5 seconds, 3-step visual escrow flow (Lock, Deliver, Release), a 16:9 slot for a future launch video (shown once the file exists), proof strip, FAQ, one primary call to action.
2. App screens restyled onto the Light-Mode FinTech tokens: `/login` (and `/register`), `/dashboard`, `/inspector`.
3. **4-step visual milestone stepper** (Pending, Funded, Submitted, Released) on every milestone, plus branch end-caps for Disputed, Refunded, Cancelled.
4. **"What happens next?" cue** on every milestone and every empty state.
5. **Dev-only 1-click role switcher bar** (Client, Freelancer, Arbitrator, Admin) on every page in the dev profile, with cross-tab session-change detection.
6. **Human Copy Rule** on every screen.
7. All 7 states per screen.

### Non-goals

- Any change to ledger, concurrency, service, scheduler, AOP or test code.
- New backend endpoints or schema.
- Dark mode, theme toggle, i18n beyond `en-IN` formatting.
- Real payment gateway, email, KYC, notifications, forgot-password.
- Real video production (only the frame).
- Customer testimonials, logos or usage statistics.

## 7. Hard constraints

| Constraint | Consequence |
|---|---|
| `src/main/java/` is untouched. All 30 tests keep passing without edits. | Only two Java edits are approved, both in Stage 4: `UiController.home` (landing route) and the four dev seed display names in `DevDataSeeder`. |
| Light-Mode FinTech from Figma Page 1 only. | Dark archive ignored. |
| No font CDN; the viva may be offline. | v2.1: two OFL faces bundled in `static/fonts/` (Plus Jakarta Sans for display and figures, Inter for text; latin + latin-ext so ₹ renders in the face), with metric-matched local fallbacks. Red Hat (FIN-D) was rejected: none of its three families has a ₹ glyph. |
| Tailwind CDN with local fallback must keep working. | `tokens.css` stays plain CSS. |
| Existing JS API surface (`EscrowApi`, `EscrowUi`) is extended, not replaced. | Stage 3 adds primitives. |

### UI markers pinned by existing tests (Stage 4 must keep every one)

| Page | Must still appear in the HTML |
|---|---|
| `/login` | `Milestone Escrow`, `id="login-form"`, `id="register-form"`, `/js/tailwind-fallback.js`, `/js/api.js`, `/js/auth.js`, `placeholder="••••••••"`, UTF-8 response |
| `/dashboard` (client) | `CLIENT Workspace`, the signed-in name, `id="create-contract-form"`, `id="contracts-container"`, `id="nav-logout-btn"`, `/js/dashboard.js` |
| `/inspector` | `Live Ledger &amp; Audit Inspector`, `id="inspector-accounts-container"`, `id="inspector-ledger-container"`, `id="inspector-audit-container"`, `/js/inspector.js` |
| `/health-ui` | still renders (dev smoke page) |
| `api.js` | contains `Idempotency-Key` and `X-CSRF-Token` |

**Conflict to resolve:** the test wants the literal `CLIENT Workspace` in the dashboard, but the Human Copy Rule bans raw enums on screen. Plan: the visible heading says "Your workspace" and the literal sits in a non-visible `data-workspace="CLIENT Workspace"` attribute on `<main>`. No test edit needed. Approved (see section 14, decision 1).

## 8. Heuristic audit of the current app (`ux-heuristics`)

Method: read the JSPs, `api.js`, `ui.js`, `dashboard.js`, `inspector.js` and the controllers on 2026-12-15, and the Day 6 and gap-audit notes. This was an audit of the code, not a fresh run in the browser (the database was not started in this session), so wording that depends on rendered output should be rechecked in Stage 4.

Severity: 4 catastrophic, 3 major, 2 minor, 1 cosmetic.

| # | Finding | Evidence | Heuristic | Sev | Fix (where specified) |
|---|---|---|---|---|---|
| U1 | Raw identifiers shown: `Milestone 2 (ID 7)`, `Contract #1`, `Dispute #3`, `Milestone ID 7`, `User #3`, `#12 ESCROW`, `Milestone #2`, `CONTRACT #4` | `dashboard.js` 113, 222, 282, 362, 406; `inspector.js` 76, 88-90, 105-107, 123; `ui.js` 327, 398 | Match real world (2) | **3** | Name book, plain labels. All screens |
| U2 | Times shown as `2026-12-15 14:02:11 UTC`; footer says "Times shown in UTC"; due-date field is "(UTC)" | `api.js` 52-57, `inspector.js` 7, `dashboard.js` 256, 520, `footer.jspf` | Match real world (2), Recognition (6) | **3** | Local, human time everywhere. Dashboard, inspector, footer |
| U3 | No landing page: `/` redirects to `/login`; a visitor never learns what the product is | `UiController.home` | Trunk test, Don't make me think | **3** | New landing page |
| U4 | Lifecycle is a pill only; nothing shows how far along a milestone is or what comes next | `dashboard.js` milestone card | Visibility of status (1), Zeigarnik, Goal-gradient | **3** | Stepper plus "What happens next?" |
| U5 | Switching role takes logout, login page, quick-fill click, sign in (about 4 steps) | `auth.jsp`, `UiController.login` redirects signed-in users | Efficiency (7) | **3** (for demos) | Role switcher |
| U6 | Second tab logs in as another role: the first tab keeps a stale CSRF token and the next write fails with 403 `Missing or invalid CSRF token`, a message that names no cause | `SessionFilter` 54, 67; `AuthController.login` rotates the session | Error recovery (9), Visibility (1) | **3** | Switcher plus cross-tab notice |
| U7 | Heading `CLIENT Workspace`, role chip `CLIENT`, raw `ESCROW`, `RELEASE`, `WALLET` types in tables | `dashboard.jsp` 7, `header.jspf` 61, `inspector.js` | Match real world (2) | **2** | Role and type labels |
| U8 | Ledger columns "Debit (−)" and "Credit (+)" assume accounting knowledge | `inspector.js` 98 | Match real world (2) | **2** | "Money moved from / to" first, accounting columns behind a toggle |
| U9 | The "Due date and time (UTC)" field makes the user convert time zones | `dashboard.js` 256-258 | Error prevention (5), Tesler | **2** | Local time input, system converts |
| U10 | Wallet shows first 8 entries with no "view all" | gap audit C9 | Flexibility (7) | **1** | "View all" link |
| U11 | Inputs and quick-fill are fine; password has no show/hide | `auth.jsp` | Flexibility (7) | **1** | Show-password toggle (optional) |

Strengths to keep: confirm dialogs state amount and recipient; every button gives instant feedback (busy spinner, top progress bar); disabled buttons carry a reason (A4, A5); errors keep typed input; idempotency keys make retries safe; the footer honestly says the gateway is simulated; role-blocked actions are hidden or explained.

Current score estimate by the skill's rule: start at 10, minus about 2 for U1/U2 (failed "Is the main action obvious / does the system speak my language"), minus 2 for U3 and U4 (orientation, progress), minus 2 for U5/U6 (flow efficiency and recovery) gives roughly **4 of 10**. Target after Stage 6: 9 or more with no severity-3 left.

## 9. Everyday-things analysis (`design-everyday-things`)

| Principle | Today | Decision |
|---|---|---|
| Gulf of execution: what can I do, which control? | The next action is a button among several; the settle action is solid green and 44 px, which is good | Keep. The action that matches the stepper's current step is the solid button, and the stepper sits directly above it (natural mapping) |
| Gulf of evaluation: what happened, did it work? | Toast plus pill change; no sense of progress | Stepper advances, toast says what happened in plain words, "What happens next?" updates |
| Signifiers | Pills carry icon plus label; disabled buttons say why | Stepper uses number or tick plus label. Dev bar is amber and says DEV ONLY. Video frame shows no play button until a video exists (no false affordance) |
| Mapping | Money direction is implied | Say it as a sentence: "You pay ₹45,000.00 through the payment gateway and it is held in escrow" (Fund debits the gateway, not the client's wallet) |
| Constraints and error prevention | Dialog confirms; reclaim disabled until unlocked | Keep. Add "This cannot be undone" to approve and resolve. Block second submit while busy (already joined requests) |
| Feedback speed | Busy button and progress bar | Keep. Money still changes only on server confirmation |
| Conceptual model | Escrow is jargon to many | One-line model: "Escrow is a locked box both sides can see into." Verbs match across landing and app: Lock, Deliver, Release |
| Slips vs mistakes | Approve is irreversible | Approve dialog names recipient and amount; destructive dialog focuses "Go back" |

**One term per concept.** Landing steps are Lock, Deliver, Release. The 4-step stepper states are Pending, Funded, Submitted, Released. Button labels follow the landing verbs:

| Landing verb | State it produces | Who | App button |
|---|---|---|---|
| (waiting) | Pending | Client | **Lock ₹45,000.00** (replaces "Fund") |
| Lock | Funded | Client | (none; waits) |
| Deliver | Submitted | Freelancer | **Deliver work** (replaces "Submit") |
| Release | Released | Client, timer, or arbitrator | **Approve and release** |

Renaming "Fund" and "Submit" is a copy change in `dashboard.js` and `ui.js` only. Approved (section 14, decision 4).

## 10. Human Copy Rule: inventory and replacements

No user-facing surface shows an identifier, raw enum, raw UTC, seed value, `null` or `undefined`. Dev-only routes (`/health-ui`, the dev bar) may show raw values if clearly marked.

| Today | Replace with | Data source |
|---|---|---|
| `Milestone 2 (ID 7)` | `Milestone 2 of 3: Homepage design` | `seq`, milestone count from contract, `title` |
| `Contract #1` | The contract title; if both parties matter, `Website redesign with Priya Nair` | `title`, `freelancerName` or `clientName` |
| `Dispute #3`, `Resolve dispute #3` | `Dispute on "Homepage design"` | `milestoneTitle` |
| `User #3` (inspector actor, owner) | `Aarav Mehta`, or `You`, or `Platform` / `Automatic release` when there is no actor | Name book from `GET /api/contracts` plus the signed-in user |
| `#12 ESCROW`, `#4 WALLET` | `Escrow for "Homepage design"`, `Priya's wallet`, `Payment gateway` | Account type plus owner or milestone title |
| `CONTRACT #4` in audit | `Contract "Website redesign"` | Name book |
| `RELEASE`, `FUND`, `RECLAIM` | `Paid to freelancer`, `Locked in escrow`, `Returned to client` | Type label map |
| `2026-12-15 14:02:11 UTC` | `Today, 2:02 pm` (Today, Yesterday, `14 Dec, 2:02 pm`, with the year when it is not this year) | `Intl.DateTimeFormat('en-IN')`, local time, full value in `title` |
| `Times shown in UTC` (footer) | `Times shown in your local time` | static |
| Inspector stamp `14:02:11 UTC` | `Updated just now` or `Updated 2:02:11 pm` | local |
| Due date input labelled UTC | `Due date and time` (local); hint `Priya will see this as 20 Dec, 6:00 pm IST` | input is local, converted by JS |
| `CLIENT Workspace`, role chip `CLIENT` | `Your workspace`, `Client` | role label map |
| `Seed` or `Demo` in names | Realistic names in the dev bar (section 14, decision 3) | dev only |
| `Missing or invalid CSRF token` | `Your session changed in another tab. Reload this page to continue.` | map `CSRF_INVALID` |
| `NETWORK_ERROR`, `HTTP_500` | `We could not reach the server. Your input is saved. Try again.` | existing mapping, copy refined |

Name resolution needs no Java change: `GET /api/contracts` already returns `clientName`, `freelancerName`, titles and ids for every party, and returns all contracts for Admin and Arbitrator. A client-side name book (id to name) is built from it, plus the signed-in user. Where an id still cannot be resolved the label is a role word ("Another member"), never a number.

## 11. Role switcher (dev only)

| Item | Decision |
|---|---|
| What | A strip above the nav on every page: `DEV ONLY · Viewing as  [Client] [Freelancer] [Arbitrator] [Admin]`. The active role is pressed. On `/` and `/login` nothing is pressed and the label reads "Sign in as". |
| How | One click posts the seeded credentials to the existing `POST /api/auth/login`, replaces the page's CSRF token with the one returned, and reloads the current page (Arbitrator on `/inspector` goes to `/dashboard`, as the server already does). No logout step. |
| Why it clashes today | All tabs share one session cookie. A login in any tab rotates the session and CSRF token for every tab; tabs that were already open hold the old token and their next write returns 403. |
| Cross-tab guard | After a switch the page broadcasts `{ userId, name, role }` on a `BroadcastChannel` (with a `storage` event fallback). Every other open tab shows a bar: "Your session changed to Priya (Freelancer) in another tab. Reload to continue." with a Reload button, and disables its write buttons until reload. A tab also checks `GET /api/auth/me` on `visibilitychange` and compares it with its own user id. |
| Not shipped to production | Rendered only when `isDevProfile` is true (already available to JSPs and `api.js`). Credentials come from server-rendered data attributes in the dev profile only, exactly as the login quick-fill does today. With the profile off, neither markup nor script exists. |
| Visual | Amber dev tokens (`--color-dev-*`), 44 px segments, sticky, 4.5:1 text. Labelled clearly so a screenshot never shows it as product UI. |

## 12. Success measures

| Measure | Target | How checked |
|---|---|---|
| 5-second test on `/` | 4 of 5 first-time viewers can say what it is and who it is for | Show the hero for 5 seconds, ask |
| Role switch in a demo | 1 click, under 2 seconds, zero CSRF errors across two tabs | Manual run in Stage 6 |
| Jargon on user surfaces | 0 occurrences of `#<number>`, `ID <number>`, `UTC`, raw enums, `Seed`, `null`, `undefined` | `grep` on rendered text in Stage 6 plus a browser pass |
| Contrast | 0 failing pairs | `python docs/tools/check_contrast.py` |
| Tests | 30 of 30 pass, none edited | `.\mvnw.cmd test` |
| Responsive | No horizontal scroll and no clipped money at 390x844 and 1440x900 | Browser screenshots in Stage 6 |
| Stage 6 gate | unslop at least 21 of 24, steve-jobs review at least 9 of 10, refactor-screen clean | Run in Stage 6 |

## 13. Stage plan and gates

| Stage | Deliverable | State |
|---|---|---|
| 1 | This PRD and the four screen specs | **Approved 2026-12-16** |
| 2 | `DESIGN_REFS.md`, `DESIGN_SYSTEM.md`, `tokens.css`, contrast report | **Approved 2026-12-16** |
| 3 | Components, showroom, component audit | Built. `/dev/ui-kit` (dev profile only) shows every primitive in every state. `check_contrast.py --raw-hex` reports 0 failures and no raw literals. |
| 4 | Screen assembly | Built: landing, auth, dashboard, inspector. 30 of 30 tests pass unmodified. Checked in a browser at 1440 and 390 wide on the dev profile; the Stage 6 gate scores have not been run. |
| 5 | Motion pass | **Done 2026-12-16.** Press feedback, dialog and drawer entry, one hero reveal on `/`. Nothing animates on polled data. Reduced motion (emulated) is opacity only. |
| 6 | Reviewer gate | **Done 2026-12-16.** unslop 21 of 24, steve-jobs review 9 of 10, refactor-screen passed with Taste 14 of 16. All three scored by the builder; see `PROJECT_STATE.md` for what was not verified. |

## 14. Decisions (approved 2026-12-16)

Stages 1 and 2 were approved. The five open questions were answered as follows. These are now requirements for Stages 3 and 4.

| # | Question | Decision | Where it lands |
|---|---|---|---|
| 1 | `CLIENT Workspace` test pin | **Yes.** Keep the literal in a hidden `data-workspace="CLIENT Workspace"` attribute on `<main>`. The visible heading is "Your workspace". Zero tests are modified. | Stage 4, `dashboard.jsp` |
| 2 | Landing route | **Yes.** Make the one-line edit in `UiController.home` so anonymous `GET /` renders `landing.jsp` (signed-in users still go to `/dashboard`). It is the only Java change the redesign needs apart from item 3. | Stage 4, `UiController.java` and new `landing.jsp` |
| 3 | Dev seed names | **Yes.** Update the four display names in `DevDataSeeder.java` to realistic Indian names (see below) and keep the one-line SQL note for existing `escrow_db` rows. Dev profile only; no test asserts these names (checked). | Stage 4, `DevDataSeeder.java` |
| 4 | Button verbs | **Yes.** "Fund" becomes **Lock funds**, "Submit" becomes **Deliver work**, "Approve" becomes **Approve and release**. The show/hide password toggle is included on `/login` (and `/register`). | Stage 3 (`ui.js`, `dashboard.js`, `PasswordField`) and Stage 4 |
| 5 | Launch video | **Local `<video>` file**, no autoplay, target length about 60 to 90 seconds, swapped into the hero frame via `data-video-src` so it works offline during the viva. No third-party embed. | Stage 4 hero; the video file itself is supplied later |

### Seed names

The four accounts keep their emails and passwords. Only the display name changes. The mapping below is my reading of your examples (the specs already use Aarav as the client and Priya as the freelancer). Rohan Kulkarni is confirmed as the Arbitrator name (2026-12-16).

| Email | Role | Old display name | New display name |
|---|---|---|---|
| `client@escrow.test` | Client | Demo Client | Aarav Mehta |
| `freelancer@escrow.test` | Freelancer | Demo Freelancer | Priya Nair |
| `arbitrator@escrow.test` | Arbitrator | Lead Arbitrator | Rohan Kulkarni |
| `admin@escrow.test` | Admin | Platform Admin | Platform Admin |

`seedUserIfMissing` does not rename users who already exist, so a database that was seeded earlier keeps the old names until this one-time update is run against `escrow_db` (the demo database; the test database `escrow_test` is rebuilt by the tests and needs nothing):

```sql
UPDATE users SET full_name = CASE email
  WHEN 'client@escrow.test'     THEN 'Aarav Mehta'
  WHEN 'freelancer@escrow.test' THEN 'Priya Nair'
  WHEN 'arbitrator@escrow.test' THEN 'Rohan Kulkarni'
  WHEN 'admin@escrow.test'      THEN 'Platform Admin'
END
WHERE email IN ('client@escrow.test','freelancer@escrow.test','arbitrator@escrow.test','admin@escrow.test');
```

The column is `users.full_name` (checked in `db/schema.sql`). Contract and milestone rows keep no copy of the name, so nothing else needs updating.
