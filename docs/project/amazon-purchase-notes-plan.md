# Amazon purchase notes — approved simplified plan

Approved by user 2026-12-02. Replaces the separate Amazon evidence database design. Email import is first; extracted retail CSV import follows through the same note-writing workflow.

## User workflow

1. Open Amazon review in an account and select/drop multiple Amazon emails (`.eml` or Yahoo raw `.txt`). Later accept extracted retail order/refund CSV files directly.
2. Preview purchase descriptions, order number, event date and amount when available. Missing amounts stay unknown. Raw files stay only in the current import session.
3. For priced purchases suggest same-amount nearby Amazon transactions; for amountless delivery emails offer explicit manual transaction selection. Nothing is preselected or written without confirmation.
4. Confirm append/update of a marked Amazon section in the transaction's notes. Existing unrelated notes remain intact. Reimport of the same source is a no-op or a reviewed update, not another copy. Normal Undo reverses the note update.
5. Run Auto-categorize normally. After disclosure consent the AI can use bounded purchase descriptions from recognized Amazon note sections, while unrelated notes and order IDs stay excluded. Category preview/apply/Undo remains intact; note edits invalidate a pending category proposal.

Unmatched purchases remain only in the current preview. Closing discards that preview; reupload later. No new tables, migrations, persistent Amazon inbox, automatic transaction creation or automatic splits. Existing legacy JSON/split review stays available.

## Implementation constraints

- Reuse Actual transaction notes, native batchUpdateTransactions and undoable command pattern. No finance metadata store or standalone service.
- Use a small versioned recognizable note block with a stable source ID, human-readable purchase details and strict bounds. Normalize embedded delimiters/newlines to prevent product text from escaping the block. Recognize only app-generated valid blocks when updating; preserve all other text. Source IDs and order numbers are local metadata, not provider input.
- Canonical helper owns creating/parsing/upserting blocks; parser extracts Amazon details only, not all notes. Max 20 products, 4,000 code points and 8 KiB provider evidence. Bound note additions and file input, report truncation explicitly.
- Existing MIME helpers may be extracted/reused. Handle quoted-printable/base64/HTML, folded/encoded subject, message timezone, bidi order IDs, vague subject summaries and absent totals. Do not fetch links/images or commit the private user email.
- A delivery event does not invent a charge. Match known amount/direction/currency exactly with nearby date ranking. Unknown amount/currency or multiple candidates requires manual confirmation; keep the warning visible. Scope suggestions to the opened account and allow explicit date search.
- Backend note-apply command checks expected budget, source/target preview fingerprint and eligibility, preserves ledger amount/payee/category, and uses normal Undo. Ordinary user note edits must not be overwritten by an old preview.
- AI snapshot includes notes in its local fingerprint, but serializes only parsed sanitized purchase product evidence. Preview and apply use the same note extraction helper. Preserve existing receipt evidence and category allow-list/scope/include-already-categorized settings. Mixed/vague/truncated data produces appropriately cautious suggestions.
- Minimal code comments; meaningful names. Focused tests and one independent implementation review per task, final whole-feature review. Retain old database branch as reference; do not merge PR85.

## Tasks and file ownership

### N1 — Email-to-notes workflow

- Shared notes block helpers + tests, real email parser + tests, lightweight matching helpers.
- Native note-update command wired into finance/app.ts and command tests.
- Account Amazon review modal email section/new component with multi-file preview, per-file failure/cancel, transaction selection and explicit append/update. No AI call on import.
- Tests: actual amountless delivery shape, MIME/encoding, duplicate/update preservation, malformed block/delimiter input, stale target/budget protection, unchanged amounts/categories, Undo, and accessible UI flow.

### N2 — Notes-to-AI connection

- Shared categorization snapshot/fingerprint, transaction scope projection, native apply revalidation, AutoCategorizeModal disclosure/request and sync-server gateway validation/prompt.
- Send only recognized product evidence after consent; redact embedded private IDs/addresses/cards/URLs. Preserve unrelated notes locally. Test serialized payload limits, stale edits, legacy receipt behavior, allow-list and category apply/Undo.

### N3 — Email delivery verification and PR

- Synthetic browser flow: batch emails → manual note attachment → reload → mocked AI preview → apply/Undo; price-bearing email suggestion and duplicate reimport. Check narrow layout and existing legacy Amazon split flow.
- Focused tests, relevant static checks, full typecheck and production browser build. README/release note; publish feature branch/PR using gh and untouched PR template. Review agents post findings via root; coding agents respond/fix.

### N4 — Extracted CSV input

- Add retail/returns CSV adapters only after email flow works. Use published header evidence, verify actual schema, preserve nullable descriptions if monetary meaning is unknown. Same note confirmation path; no new storage or ZIP handling.
- Distinguish order vs shipment amounts and refunds; repeated subtotal is not a shipment ID. No invented bank charges or arbitrary subset matching. Overlapping imports reuse stable note source IDs. Unsupported schemas show clear errors.
- Test adapter and reuse browser note/AI flow, publish a dependent CSV PR with independent review. The specific user's export remains unverified until supplied; state tested layouts accurately.

## Superseded work

PR85/branch `agent/amazon-email-evidence` contains the old schema work. Preservation commit `dcdfa0b86` holds the tested review fixes locally. New work branches from integration `51678e04b` and does not include those migrations or tables.
