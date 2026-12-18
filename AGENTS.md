<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Payer contact routing lives in the database (pick_spoc + insert triggers on tasks/escalations) so the hourly engine and manual flows share one rule.

- Denial/short-payment recovery records are opened by a database trigger on claim status so every path (manual, payment, import, reconciliation) creates them.

- Role rules: platform defaults in role_permissions; per-hospital overrides in hospital_role_permissions, resolved inside has_permission/my_permissions so RLS and UI share one rule.
- Locked pages are derived from MODULE.VIEW via src/lib/access.ts PAGE_MODULE; one map drives nav locks and the page lock screen.
- Shared RCM definitions (statuses, task types, categories, ageing buckets, outstanding) live only in src/lib/rcm-definitions.ts, mirrored by SQL claim_outstanding(); one definition prevents pages disagreeing.
- Multi-table money changes (bank match, denial outcome) run in SQL functions reconcile_receipt / save_denial_outcome so they are atomic.
- Hospital mailbox grants are encrypted in server-only app_user_connections and bound to the authorising user, provider and hospital; every operation verifies hospital-admin access before privileged reads, preventing cross-hospital credential reuse.
- Mailbox consent: public no-write return page plus an authenticated, expiring, single-use hospital-bound intent; only the signed-in opener stores credentials.
- Email intake stores immutable hospital-bound messages, exact-number candidates, rules-based proposals with an AI Gateway fallback only for emails the rules cannot read (AI claim refs must appear verbatim and match exactly; AI confidence never high) and private attachments with extracted text; claim changes apply only via SQL apply_email_event after staff review (status/approved amount/query/note, never money or settled claims) so every apply is atomic and audited.
- Incoming emails keep a connection UUID without a foreign key so mailbox disconnection never deletes or blocks email history.
- Mailbox intake reads admin-chosen folders on demand or via one hourly managed schedule (/api/public/jobs/mailbox-sync) only for mailboxes with auto_sync on; per-folder watermarks avoid re-reads, service role stores, staff review through RLS.
- Executive companion answers use a pure tested domain engine and fully paginated, hospital-scoped authorised server reads; payment-date collections, claim-date cohort trends and current operational risk remain distinct, with explicit evidence limits. Browser speech handles voice without LLM-generated figures or automatic writes.
- Claim recovery advice uses a pure, tested operational-risk engine over the existing authorised claim detail data; scores are never denial probabilities, appeal guidance never invents policy clauses, and drafts save through existing audited claim notes without financial or status changes.
- Payer dossiers are read-only claim-date cohorts computed by a tested pure engine from fully paginated hospital-scoped RLS reads; cash, TDS, outstanding and recovery records remain separate, and missing tariff/date evidence is explicit to prevent misleading negotiations.
- Emailed annexures auto-split bank credits only via pairReceiptsWithAnnexures (same hospital, total within ₹1, UTR evidence or unique amount, all claim refs resolved) then split_receipt; used attachments are marked in bank_receipts.source_file so they never split twice.
- Bulk remittances split atomically in SQL split_receipt (one bank receipt → many claim_payments via bank_receipt_id); outstanding = approved − settled − TDS − adjusted_amount, and leftover gaps close only through resolve_claim_variance into the immutable claim_adjustments ledger (PPN discount, patient share, write-off) or a disputed short-payment record, so no settled claim carries an unexplained balance.
- Sidebar groups follow eight post-discharge RCM stages in app-shell NAV; people, staff invites and admin invitations live as tabs on /team (old /users, /team-members, /invitations 301-redirect) so admins have one place.
- Scheme query replies mask identifiers in the browser (src/lib/dpdp-shield.ts) before AI drafting; the server rejects identifying text and drafts save only as claim notes, so no raw identifiers reach the AI provider.
- Scheme document checklists persist on claims under existing RLS; a database trigger enforces submission completeness so no writer bypasses the UI. Keep scheme_required_documents aligned with scheme-deficiency-domain.ts.
- Submission dossiers are built by pure src/lib/scheme-dossier.ts from the saved checklist only, so the printed index always matches what the submission gate enforces.
- Combined dossier PDFs are assembled in the browser with pdf-lib (src/lib/dossier-pdf.ts); attached clinical files are never uploaded, so no new patient-document storage is created.
- Platform administration lives under /admin with server-verified Super Admin access; SQL RPCs repeat the check and return aggregate or bounded fleet data without patient/claim details.
- Platform announcements publish atomically into hospital-scoped inboxes; published messages are immutable and reads come from notification acknowledgements.
- Super Admin session carries an exact hospital count and a small preview only; the fleet paginates server-side to avoid loading the network in the browser.
- Home-screen support is manifest-only (icons, shortcuts); no worker or offline cache; previews stay fresh.
- Field submissions (hand delivery or courier AWB) need private proof; SQL record_field_submission updates claim, tasks, timeline and audit atomically.
- AI letters: src/lib/recovery-letter.ts tokenises identifiers before AI; ai_prompt_settings only appends house style after fixed in-code guardrails; drafts save as claim notes.
- Message placeholders: src/lib/comm-templates.ts only; outbound_messages is insert-only (trigger).
- Morning briefing: pure src/lib/daily-digest.ts feeds page and email; no patient names.
- TPA reminders: pure src/lib/tpa-reminders.ts; tpa_reminder_runs claims the day slot before sending; reads never need send scopes.
- Payer grade/contract rules: pure src/lib/payer-governance.ts only; one grade everywhere.
- Payer accounts get no table policies; they read only via SQL payer_claims()/my_payer_context(), gated by payer_can_access_claim, so columns stay limited. Never mix with staff roles (trigger).
