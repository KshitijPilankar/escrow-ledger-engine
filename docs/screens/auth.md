# Sign in and create account

> **As built after Stages 5 and 6 (2026-12-16).** Where this note and the text below differ, this note wins.
>
> - The tab title follows the mode: "Create Account — Milestone Escrow" or "Sign In — Milestone Escrow".
> - The line "Arbitrator and admin accounts are set up by the platform." was removed.
> - Failure copy: "The server did not complete that. Your details are still here. Try again in a moment."

**Route / entry point:** `GET /login` (sign in) and `GET /register` (create account). One view, `auth.jsp`, two modes toggled by a segmented control. Reached from the landing page ("Sign in", "Start a protected payment"), from a 401 redirect, or by typing the address.
**Roles:** Anonymous only. A signed-in user is redirected to `/dashboard` (existing behaviour). Only Client and Freelancer can self-register; Arbitrator and Admin accounts are created by the platform.

Lenses applied: `ux-heuristics` (audit in [`PRD.md`](../../PRD.md) section 8: U3, U5, U11) and `design-everyday-things` (signifiers, error prevention, feedback).

## Purpose
Get the user into the app with the least effort. One primary action per mode: **Sign in**, or **Create account**.

## Surface & Grammar
- **User:** returning client or freelancer; first-time user arriving from the landing page; the presenter in a demo.
- **Environment:** laptop or phone, password manager likely, possibly projected.
- **Primary job:** sign in or register without thinking about it.
- **Density:** low. A single centred column, `28rem` wide, a panel on the canvas.
- **Tone:** plain and reassuring. One sentence about what the product is (trunk test), no marketing.
- **Motion level:** minimal. Press feedback and the busy button only.

## User Flow
1. Arrives at `/login` with no session (or `/register` from the landing CTA).
2. Enters email and password (or name, email, password, and picks what they are), presses the one solid button.
3. Success: the progress bar runs, then `/dashboard`.
4. Failure: the error appears above the button, focus moves to the first field to fix, typed input stays.
Exits: "What is Milestone Escrow?" link to `/`; switch mode with the segmented control.
Dev profile: the amber role switcher signs in as a seeded role with one click (no form).

## Layout

```
[Dev bar: DEV ONLY · Sign in as  Client | Freelancer | Arbitrator | Admin]   (dev profile only)
                 [ME]  Milestone Escrow
        Lock the payment first. Get on with the work.          (one sentence)
        +-------------------------------------------+
        |  [ Sign in | Create account ]   segmented |
        |  Email                                    |
        |  Password                  Show           |
        |  (error area, role=alert)                 |
        |  [        Sign in        ]  solid primary |
        +-------------------------------------------+
              What is Milestone Escrow?  ->  /
```

Register mode replaces the fields with: Full name, Email, Password (hint "At least 8 characters"), then **"I am a"** as two radio cards (replacing the old select):

| Card | Title | Detail | Submitted value |
|---|---|---|---|
| 1 | Client | I am hiring and paying for work | `CLIENT` |
| 2 | Freelancer | I deliver work and get paid | `FREELANCER` |

The two radio cards use the selected style from the Stripe "Add funds" dialog (`1:34`): brand border and tint when chosen.

## Displayed Data
| Field | Source | Display format (human copy) | Notes |
|---|---|---|---|
| Brand line | static | "Lock the payment first. Get on with the work." | One sentence under the product name |
| Email | user input | as typed, `type=email`, `autocomplete=email` | Placeholder `you@example.com` |
| Password | user input | masked, `autocomplete=current-password` / `new-password`; placeholder `••••••••` (pinned by a test) | Show/hide toggle (optional, severity 1) |
| Full name | user input | as typed, max 120, `autocomplete=name` | Placeholder `Aarav Mehta` |
| Account type | radio cards | Client / Freelancer | Never the words `CLIENT` or `FREELANCER` on screen |
| Error text | `ApiException.code` | See map below | Never the raw server message |
| Dev switcher | `isDevProfile` | `Sign in as  Client  Freelancer  Arbitrator  Admin` with the seeded display name under each | Dev only |

**Error copy map** (the server codes are stable):

| Code | Shown | Where |
|---|---|---|
| `INVALID_CREDENTIALS` | The email or password is not right. Check both and try again. | Above the button; focus to password |
| `EMAIL_EXISTS` | An account with this email already exists. Sign in instead. | Under email, with a "Sign in" link that switches mode and keeps the email |
| validation (password length) | Use at least 8 characters. | Under the field, on blur |
| validation (email) | Enter an email like name@example.com. | Under the field, on blur |
| `NETWORK_ERROR` | We could not reach the server. Your details are still here. Try again. | Above the button |
| other | Something went wrong on our side. Try again in a moment. | Above the button |

## Required Components
Existing: `panel`, `segmented`, `field`, `input`, `btn`, `alert`, `EscrowUi.withBusy`. New in Stage 3: `btn--primary`, `RadioCard` (the role choice), `PasswordField` (optional show/hide), `DevRoleSwitcher`. The old `quick-fill` panel is **removed**: the switcher does its job in one click, and two dev controls on one page is clutter (Occam).

## States

| # | State | What the user sees / can do |
|---|---|---|
| 1 | Ideal | Sign-in mode with two fields and one solid **Sign in** button. Create-account mode with three fields, two radio cards and one solid **Create account** button. Fields have visible labels, a 3:1 border and a 44 px height. |
| 2 | Empty | First visit: empty fields with example placeholders. In register mode no role card is pre-selected, and the submit button explains itself on press if nothing is chosen ("Choose Client or Freelancer."). |
| 3 | Loading skeleton | N/A: static form, no data to load. After submit the button shows its busy spinner and the top progress bar runs; the form keeps its height, so nothing shifts. |
| 4 | Extreme / messy data | Name of 120 characters or non-Latin script wraps in the field and is accepted as typed. Email with plus-tag or uppercase is trimmed and accepted. Password of 72 characters accepted, 73 stopped with "Use 72 characters or fewer." Browser autofill and password managers work (correct `autocomplete`). 200% zoom and 320 px: single column, no clipping. |
| 5 | Optimistic UI | The button goes busy at once (under 100 ms). The app does not pretend the user is signed in before the server says so. On failure the busy state ends, the error appears, and all typed values stay. |
| 6 | Error / offline | Plain cause and retry for each code in the map above. Offline: "We could not reach the server. Your details are still here. Try again." The same button retries. Input is never cleared. |
| 7 | Role / permission | Signed-in visitors are redirected to the dashboard. Register mode offers only Client and Freelancer, with a muted line: "Arbitrator and admin accounts are set up by the platform." Dev profile: the switcher bar is present; production: neither markup nor script exists. |

## Human Copy Check
- [x] No IDs, raw enums, raw UTC, seed values or null/undefined are shown to users (the role is chosen as "Client" and "Freelancer"; values stay in the `value` attribute)
- [x] Every label is plain language
- [x] Server messages are mapped; `Invalid email or password` is replaced by the friendlier line above, and it does not reveal which of the two was wrong

## Test-pinned markers (must remain in the HTML)
`Milestone Escrow`, `id="login-form"`, `id="register-form"`, `/js/tailwind-fallback.js`, `/js/api.js`, `/js/auth.js`, `placeholder="••••••••"`, UTF-8 response. `auth.js` can change its internal ids (for example the role select becomes radios) because no test pins them.

## Open Questions
1. Resolved: the show/hide password toggle is included (PRD section 14 decision 4).
2. Should `/register?role=freelancer` pre-select a card so the landing page can later link by audience? Not needed for approval.
