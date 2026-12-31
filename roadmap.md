# Roadmap (post-discharge scope, audit order)

- [x] Government schemes: strict pre-submission gate and persisted claim checklist; synthetic signed-in save/reload/block/submit flow and direct-write rejection verified
- [x] A: money defects, pre-auth removal, shared definitions, hourly engine
- [ ] A: move demo orgs/hospitals/payers out of the first migration into an optional seed file
- [ ] B: handover import (pending discharged cases) + documents & checklist; replace Discharge Handover screen
- [ ] C: submission details (date, channel, ack no., resubmission count); one reply per query, Closed state
- [ ] D: deduction ledger, appeal levels and grievance refs
- [ ] E: reconciliation split matching (one credit → many claims)
- [ ] F: management dashboard / MIS + email alerts
- [x] G: menu by eight stages, merged team admin (/team)
- [ ] G: remaining security gaps
- [x] Email intake: hospital admin connection options + secure hospital-scoped OAuth storage
- [ ] Email intake: activate separate hospital-authorised Gmail and Outlook connections (waiting for provider client setup)
- [x] Email intake Phase 1: hospital-scoped message, exact-match, proposed-event and private attachment foundation; verified isolation and confirmation guards
- [x] Email intake: on-demand mailbox reading into Email Review with exact matching and staff confirm/reject
- [x] Email intake: folder choice, hourly automatic checking, attachment text, rules-based parsing, staff-applied audited claim updates
- [x] Email intake: TPA/insurer sender packs, request type (pre-auth/enhancement/final) and deduction capture
- [x] Email intake: CSV/Excel remittance attachments read and turned into bulk-split lines (copy into Split)
- [x] Email intake: AI fallback for emails the rules cannot read (suggestion only, staff apply)
- [ ] Email intake: OCR for scanned PDF attachments
- [x] Voice Action Plans: claim and TPA/insurer recovery reports, read aloud, print/PDF
- [x] Claim Recovery Advisor: explainable risk indicators, chase priority, evidence-based appeal drafts; signed-in draft save/readback, unchanged money and mobile layout verified
- [x] CXO Payer Negotiation Dossier: hospital/payer/date scope, settlement evidence, recovery agenda, balance-conflict checks, claim annexure and printable meeting pack; populated signed-in report and database totals verified
- [x] Sprint 1: 1-to-N bulk UTR split (annexure paste) and zero-variance gap resolution (PPN discount, patient share, dispute, write-off)
- [x] Executive Companion: hospital-scoped collections, departments, operational risk, trends and accountable claim next steps; signed-in 820-claim totals and 786-payment cash/TDS verified, named payer/claim scope, unknown-name guards, print controls and mobile layout checked. Live microphone recognition remains browser/device-dependent.

## Platform Command Tower

- [x] Separate Super Admin home/navigation from hospital desks
- [x] Real aggregate departmental pulse, government gate and utilization
- [x] Paginated hospital fleet and in-app broadcasts/activation campaigns
- [x] Verify signed-in admin/staff access, publication/readback and mobile layout

## Mobile home-screen shortcut

- [x] Add manifest, logo icons and existing-page shortcuts without offline caching
- [x] Verify 360px/480px phone layout, preview-to-published installation guidance, icons and normal signed-in admin home routing; actual phone installation requires publishing

## Mobile field submission

- [x] Hand-delivery inward reference and receiving-counter capture with required private proof
- [x] Courier/Speed Post AWB and service capture with required private proof
- [x] Atomic claim status, submission date, preparation-task, timeline and audit updates
- [x] Claim-page acknowledgement details and signed proof viewer
- [x] Verify both signed-in mobile flows, proof readback, permissions and phone layout

## Communications (G-31)

- [x] Template studio with placeholders (platform defaults + hospital templates), compose from a claim, insert-only outbound log; compose, preview and placeholder guard verified in preview
- [ ] Record-as-sent not clicked in preview (log entries are permanent); automatic sending arrives with G-30/G-33

## Morning Briefing (G-33)

- [x] On-demand briefing page: red alerts, broken promises, queries and follow-ups due, unsubmitted claims; copy as email and print; verified in preview with a demo hospital
- [ ] Automatic 08:30 delivery — waits for the scheduler (G-38) and a way to send email from the hospital mailbox

## TPA reminders (G-30)
- [x] Pending claims grouped by payer, CSV list, preview, record as sent, weekday schedule and settings
- [ ] Real sending from a hospital mailbox — waits on registering the Gmail and Outlook sign-in apps for RCM Buddy and a hospital connecting its mailbox; not tested end to end

## G-24 Timely filing
- [x] Discharge-based operational targets using existing SLA resolver; unknown evidence explicit; claim-only watchlist and field countdowns
- [x] 148 tests pass; signed-in empty watchlist, hospital selection, field queue and 390px layout verified. No draft/ready claims exist in live data; populated countdown/proof-entry path tested only by domain tests, not live rows.

## G-04 Short-Payment Desk
- [x] Tab inside Denials & Recovery; per-hospital limit with per-TPA/insurer limits (TPA → insurer → hospital → ₹1,500), co-pay switch and reply days; letter and update actions reused
- [x] Signed-in check: one live short payment shown, payer limit saved, claim moved below limit, limit removed. Contest-sent/overdue stages covered by tests only (no live record in that stage)

## G-10 / G-11 / G-12 Payer governance
- [x] Contracts with 90/60/30-day expiry and tariff-review alerts (Payers → Contracts & grades, Morning Briefing notice)
- [x] A–D payer grade (realisation 60, deductions 25, speed 15) on concluded claims: 12-month ranking per hospital, any period in the payer dossier
- [x] Meeting log with payer commitments (pending / kept / broken, overdue flag) in the payer dossier
- [x] Signed-in check: contract saved with 20-day alert, briefing notice, meeting and overdue commitment saved then marked kept, grades listed for a hospital with claims; test rows removed. 164 tests pass.
- [ ] Not built: contract alerts in the copied briefing email, automatic matching of commitments to bank receipts

## Payer portal
- [x] Phase 1: separate payer identity (one account = one insurer or TPA), staff/payer separation, limited claim list only for hospitals with an active contract; isolation checks pass (rolled back), 167 tests pass
- [x] Phase 2a: Super Admin Payer Accounts screen (invite/link, hospital access, suspend, restore, revoke); checked signed in with a synthetic account, removed after. Real invitation email not sent in the check
- [ ] Phase 2b: payer sign-in landing and read-only claim viewer
- [ ] Phase 3: payer queries and approval figures with hospital-side review

## Team targets (G-39)
- [x] Monthly targets per person and hospital (cash, claims settled, recovered, appeals, follow-ups), live achievement credited to who recorded the work, pace (achieved / on track / lagging), ranking; staff see own line, managers the team; verified signed in with a test target
- [x] Credit by claim owner as a second view (recorded-by stays the default); verified with a rolled-back assignment — no claim has an owner today, so it shows everything under 'no owner assigned'
- [x] G-40 weekly scorecard: Monday–Sunday week vs 7 days' share of the monthly target, week-on-week change; checked on screen with a temporary target, no live activity in recent weeks

## Hospital setup workbook
- [x] Existing atomic save routine and spreadsheet library
- [x] Guided six-sheet workbook with dropdowns and browser-side parsing
- [x] Settings/menu entry, preview and explicit confirmation, optional staff invitations
- [x] Download/upload review checked in signed-in preview; synthetic SQL verified five-section saving, repeat safety, rollback and hospital isolation
- [x] All 193 tests passed; desktop and 480px phone layouts checked
- [ ] Staff invitation email delivery: optional invitation UI is wired; no real invitation sent in this check

## C-02 Repeat payer queries
- [x] Detection from query wording and claim history; staff can raise the suggested round
- [x] Shared SQL insert gate: rounds, shortened deadline and urgent tasks for claim and email review paths
- [x] Claim warning, Work Queue repeat-query filter and badges, Morning Briefing radar
- [x] 200 tests pass; signed-in query recording, urgent task with countdown, reload-safe filter and populated briefing verified; synthetic SQL confirmed round/task/deadline consistency. Temporary test claim removed.

## Loading layouts (skeletons)
- [x] Shared SkeletonContainer (200ms crossfade, 3s slow notice, reduced motion) on Morning Briefing, Claim detail, Work Queue, CFO Report Pack and Field Submission; checked signed in on a slowed connection, desktop and phone

## G-36 CFO Report Pack
- [x] Calculations, screen, Excel and PDF built; calculation tests pass and the screen opens signed in
- [ ] Check with a hospital that has claims, and open the downloaded Excel and PDF
- [ ] Note wrongly blames the user's role for a missing clean claim rate when no claims are decided yet
