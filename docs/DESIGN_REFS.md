# Design references (Stage 2, Mode B)

Source: Figma board, joined over TalkToFigma channel `ucc36nvl`. **Page 1 only** ("Stripe Ui References" and "Razorpay Ui References"). Page 2 (dark archive) was not opened and is out of scope.

**Locked theme: Light-Mode FinTech.** Stripe Light Dashboard sets the app grammar (`/login`, `/dashboard`, `/inspector`). RazorpayX Light Landing sets the marketing grammar (`/`).

We borrow principles and measurements. We do not copy either brand's assets, copy, logos, colours as a brand identity, or customer names.

## How the frames were read

- All 35 frames on Page 1 were exported with `export_node_as_image` at 0.3 to 0.4 scale and viewed. Frame text and page content were treated as data, not instructions.
- Colours were sampled from those JPG exports with Pillow. Treat values as direction (about 3 per channel of JPEG noise), not as specification. Final values live in [`tokens.css`](../src/main/resources/static/css/tokens.css).
- Radii and font names could not be read from raster frames. They are marked "estimated".

## Dedupe: 35 frames down to 6

The RazorpayX column is a scroll capture. Many frames differ only by scroll position or by an animation step.

| Column | Frames | Verdict |
|---|---|---|
| RazorpayX hero | `6:40`, `6:43` | Same hero at two scroll offsets. **Keep `6:40`.** |
| RazorpayX pinned animation ("Every business banking need") | `6:46`, `6:49`, `6:52`, `6:55`, `6:58`, `6:61`, `6:64` | **7 frames of one scroll animation**: headline pinned, isometric stack rebuilds. Drop all. |
| RazorpayX logo wall + section heading | `6:67` | Drop. Needs customer logos we do not have. |
| RazorpayX product tabs | `6:70` Business Banking+, `6:73` API Payouts, `6:76` Escrow+ | Same layout three times. **Keep `6:76`** (the only on-domain one). |
| RazorpayX "Ask Ray" AI band | `6:79` | Drop. AI claim, saturated blue band. |
| RazorpayX dark green "Complex money flows" | `6:82` | Drop. Dark band breaks the single-theme lock. |
| RazorpayX integrations and video testimonials | `6:85` | Drop. No customers, no videos. |
| RazorpayX stats band | `6:88` | **Keep.** Pattern only; our numbers come from our own tests. |
| RazorpayX report cards (stock photos), FAQ, footer | `6:91`, `6:94`, `6:97` | Drop (FAQ accordion pattern noted for a later landing section). |
| Stripe Home overview | `1:4`, `1:7` | Same screen, sidebar sub-nav open in `1:7`. **Keep `1:4`.** |
| Stripe Performance KPI cards | `1:13`, `1:16`, `1:19`, `1:22` | Same screen with a date popover, compare menu and a tooltip. Drop (KPI pattern is in `1:4`). |
| Stripe Balances | `1:31` | **Keep** (ledger table). |
| Stripe "Add funds" dialog | `1:34`, `1:37` | Step 1 and step 2 of one dialog. **Keep `1:34`.** |
| Stripe chrome states | `1:10` settings, `1:25` assistant panel, `1:28` notifications, `1:40` account menu, `1:43`, `1:46` personal details | Drop. Not on our screens. |

### The six analysed frames

| # | Slot | Frame | Reference |
|---|---|---|---|
| 1 | Hero | `6:40` | RazorpayX landing hero |
| 2 | Product / Escrow showcase | `6:76` | RazorpayX "Escrow+" tab panel |
| 3 | Trust / proof strip | `6:88` | RazorpayX stats band |
| 4 | Dashboard KPIs | `1:4` | Stripe Home overview |
| 5 | Detail card | `1:34` | Stripe "Add funds" dialog |
| 6 | Ledger table | `1:31` | Stripe Balances (summary table and recent activity) |

## Measured grammar

| Token family | Stripe light (app) | RazorpayX light (landing) | We lock |
|---|---|---|---|
| Page background | `#ffffff` | `#ffffff`, with soft blue wash `#d4e2ff` to `#f5f8ff` | canvas `#f6f9fc`, cards `#ffffff` |
| Muted surface | `#f4f8fb` (search box, info bar) | `#f2f7fd`, `#eaf0fc` (stat cards), `#eef5fd` (panel) | surface-2 `#eef2f8` |
| Heading ink | `#1a2c44` | `#182838`, `#222f3f` | ink-900 `#182838` |
| Body ink | not sampled | `#353b47` | ink-700 `#3a4a60` |
| Muted ink | `#7f8fa9`, `#b7aeaf` (about 3.2:1 and 2.1:1 on white) | `#7a8b9b` (about 3.4:1) | ink-500 `#526380` (4.98:1 or better on every surface) |
| Primary action | indigo `#543aff` | blue `#315eff` | brand-600 `#315eff` (5.03:1 with white) |
| Link / eyebrow | `#7c59fd` | `#465fdd`, `#4c7fff` | brand-700 `#284fe0` for text, 5.69:1 or better |
| Positive tick | n/a | teal `#389493` | green-600 `#0f7a55` for money, teal-700 for refunds |
| Borders | 1px hairline, no card shadow | 1px hairline, soft radius | hairline `rgb(24 40 56 / 0.10)`, strong `0.18` |
| Radius (estimated) | 6 to 8px controls, 8px cards | 12 to 20px panels, 8px buttons | chip 6, control 10, panel 16, media 20 |
| Type (estimated) | grotesque, 13 to 14px UI, small figures | geometric sans, two-tone display headline | OS UI stack (offline viva), display face with `-0.02em` |
| Elevation | none on cards, shadow on dialog | none on cards, tint instead | hairline first; shadow only on floating layers |

Both references use grey labels below 4.5:1. We keep their hierarchy and darken the grey.

## Frame notes: adopt and reject

### 1. Hero (`6:40`, RazorpayX)
- **Adopt:** two-tone headline (ink plus muted ink) at display size; one centred filled CTA; a soft same-hue wash behind the hero (blue to white, no purple); product mock cards floating beside the headline as proof of the product.
- **Reject:** halftone dot texture, floating UI cards on phones (they overflow at 390px), orange brand mark, "AI-native" claim.
- **For us:** headline names the payment-trust problem in 5 seconds. The right half is a calm 16:9 media frame for the future launch video, not floating cards.

### 2. Product / Escrow showcase (`6:76`, RazorpayX Escrow+)
- **Adopt:** eyebrow in brand caps ("PAY COMPLIANTLY WITH"), product name as heading, one sentence, three tick bullets, a filled CTA beside a quiet text link, product card inside a tinted panel, tab strip to switch product areas.
- **Reject:** partner-bank logos, stock portrait photo.
- **For us:** the Lock, Deliver, Release flow uses this panel shape. Left: eyebrow, heading, three bullets. Right: a tinted panel with a live-looking milestone card.

### 3. Proof strip (`6:88`, RazorpayX stats)
- **Adopt:** four tiled stat cards on a tinted band: large figure, small label under it, tabular numerals.
- **Reject:** the figures themselves (their volume, their uptime). Never reproduce another company's claims.
- **For us:** only claims we can prove from the repo, for example "30 automated tests", "0 unbalanced ledger entries", "paise-exact INR", "every change audited". The `/inspector` page is the proof link.

### 4. Dashboard KPIs (`1:4`, Stripe Home)
- **Adopt:** KPI card = small label, large figure, quiet "View" link, muted sub-line; two cards side by side above a chart card; page greeting as the heading with the date in muted ink; dashed empty state with one plain sentence.
- **Reject:** floating "Setup guide" widget, 12px labels in sub-4.5:1 grey, sidebar of `+` icons, persistent sandbox banner in navy.
- **For us:** wallet balance is the KPI. The dev banner becomes the amber role switcher.

### 5. Detail card (`1:34`, Stripe "Add funds" dialog)
- **Adopt:** radio card with selected state (indigo border plus tint) and the figure on the right; amount field with currency prefix; single filled primary ("Next") with a quiet "Close"; summary box that states what happens.
- **Reject:** two-step dialog for a one-step action; jargon fields ("SWIFT/BIC") we do not need.
- **For us:** fund, approve and dispute confirmations. They already state amount and recipient; they gain a "What happens next?" line.

### 6. Ledger table (`1:31`, Stripe Balances)
- **Adopt:** stacked summary bar with legend dots and right-aligned figures; underline tab strip (Payouts, Top-ups, All activity) over the activity list; empty state inside a dashed box with the reason and the next step; information bar in the muted tint with a dismiss.
- **Reject:** nothing structural. Wording like "Incoming" needs plain-language labels for escrow.
- **For us:** Inspector tabs become Accounts, Ledger, Audit trail, each with names instead of IDs.

## Taste Rubric (0 fails, 1 partial, 2 strong; pass is 13 of 16 with no 0 on Q1, Q3, Q7)

| Q | Criterion | `6:40` Hero | `6:76` Escrow+ | `6:88` Stats | `1:4` KPIs | `1:34` Dialog | `1:31` Ledger |
|---|---|---|---|---|---|---|---|
| 1 | Hierarchy | 2 | 2 | 2 | 1 | 2 | 2 |
| 2 | Type | 2 | 2 | 2 | 2 | 2 | 2 |
| 3 | Colour | 1 | 2 | 2 | 2 | 2 | 2 |
| 4 | Spacing | 2 | 2 | 2 | 2 | 2 | 2 |
| 5 | Craft | 1 | 2 | 2 | 2 | 2 | 2 |
| 6 | Grammar fit | 1 | 2 | 2 | 2 | 2 | 2 |
| 7 | Resilience (messy data, 390px) | 1 | 1 | 1 | 1 | 2 | 1 |
| 8 | Character | 2 | 1 | 1 | 1 | 1 | 1 |
| | **Total** | **12** | **14** | **14** | **13** | **15** | **14** |
| | Pass | adopt selectively | pass | pass | pass | pass | pass |

Why the Hero scores 12: busy halftone texture and floating cards cost Colour, Craft and Resilience, so we take the headline treatment and the wash only. Why Resilience is mostly 1: both references are shown with demo or empty data and a fixed desktop layout, so neither proves long names, huge amounts or a 390px layout. Our own screens are scored against all eight questions again in Stage 6.

## Net visual direction

"Ledger-grade calm", in light. White cards on a cool-tinted canvas, 1px hairlines, ink-navy type, one brand blue, green only where money moves, red only where it is contested, amber only for waiting and demo. Figures are tabular and right-aligned. The landing page is the same system at larger scale with one soft blue wash.
