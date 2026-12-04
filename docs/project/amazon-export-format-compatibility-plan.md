# Amazon physical order export compatibility implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** Approved by the user on 2026-12-04.

**Goal:** Correctly ingest physical orders and refunds from the supplied Amazon export, attach reviewed purchase context to existing Actual transactions, and make that context available to the existing consented categorization flow.

**Architecture:** Extend the existing CSV parser and import review screen. Keep transient previews in memory and persist approved context in `transactions.notes` through the existing guarded, undoable command. No new service, SQL table, migration, persistent inbox, or automatic ledger entries.

**Tech stack:** Existing TypeScript, csv-parse 7.0.1, React, native Actual transaction updates, Vitest and Playwright. No new dependency.

**Spec:** The design and ingestion sections below, extending [the approved notes design](amazon-purchase-notes-plan.md). Baseline: integration commit `36532b4c9`.

## Scope and design choice

The user selected physical orders and refunds first. Continue accepting extracted CSV files rather than adding ZIP extraction. Extend the current notes workflow rather than reviving the rejected Amazon database design. These reuse the established user choices and are the smallest route to compatibility.

Use `Your Amazon Orders/Order History.csv` and `Your Returns & Refunds/Refund Details.csv`, including numbered parts if supplied. Detect supported layouts by normalized headers, not filenames alone. Retain the older supported retail/refund layouts.

Do not import FileDescriptions, delivery photographs, communication preferences, digital purchases, replacement links, or return-request/status files as purchases. Those files do not replace the two financial input files in this phase. Digital support is deferred; its separate price/tax rows and D-prefixed IDs need a separate adapter, not a retail fallback.

## Current evidence

A read-only run of the actual parser on the supplied files accepted both relevant layouts but exposed quantity and status gaps. No private rows, product names, identifiers, addresses, payment details, or real-data validation counts belong in repository fixtures or logs.

- [CSV header lookup and row handling](../../packages/loot-core/src/shared/finance/amazon-csv-purchases.ts#L66) currently recognizes `Quantity`, not `Original Quantity`; missing quantity defaults to one.
- [Status handling](../../packages/loot-core/src/shared/finance/amazon-csv-purchases.ts#L143) warns for `Closed` and does not remove cancelled rows before adding products.
- [Existing storage](../../packages/loot-core/src/server/sql/init.sql#L38) already has `transactions.notes TEXT`.
- [Existing note apply](../../packages/loot-core/src/server/finance/app.ts#L439) validates the budget, target fingerprint and eligibility, rejects a duplicate attachment in the account, and updates notes only. [Command registration](../../packages/loot-core/src/server/finance/app.ts#L1037) already supplies native Undo.

## Global constraints

- One Actual app and URL; no new database tables, migrations or companion service.
- Import and preview cause no ledger writes or provider calls. Attachment requires explicit confirmation.
- Preserve unrelated notes and all ledger amounts, dates, accounts, payees and categories during ingestion.
- Keep existing limits: 100 files, 10 MiB per file, 50 MiB per batch, 50,000 CSV rows, 50 review cards per page.
- Keep evidence bounds: 20 product rows per basket, 4,000 summary code points, and 8 KiB combined Amazon/receipt provider evidence. Preserve source-truncation metadata through storage and serialization.
- Use synthetic fixtures with the actual headers. Validate real files locally and read-only; do not commit them or send them to a model.

## Design and ingestion specification

### Retail field mapping

| Export field                                                  | Normalized meaning and destination                                                                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order ID                                                      | Existing `orderId`; stable `csv:<order-id>:order` source key. Never an Actual transaction ID.                                                        |
| Product Name                                                  | Canonically normalized product text in the basket summary. Unusable text is a row error, not a render exception.                                     |
| Original Quantity; legacy Quantity                            | Prefer Original Quantity when present; otherwise use Quantity. Validate whole nonnegative integers. Include positive quantities once per source row. |
| Order Date                                                    | Validate the existing supported ISO date/timestamp formats; preserve the written calendar day in the note, not the ledger date.                      |
| Currency                                                      | Existing known currency validation; stored as source context, not an account setting.                                                                |
| Order Status and Shipment Status                              | Eligibility/review rules below. Neither proves that a particular bank charge settled.                                                                |
| Total Amount, subtotals, prices, taxes and discounts          | Do not infer a bank charge or blindly sum repeated aggregates. Retail draft `amount` remains null in this compatibility patch.                       |
| Addresses, payment method, tracking, gifts and contact fields | Ignore; do not copy into notes or provider evidence.                                                                                                 |

If both quantity columns exist and disagree, report a row error rather than choosing silently. If a quantity column is present, blank, negative or fractional values are errors, not defaults. Retain existing legacy behavior for layouts with neither quantity column, but show a quantity-unavailable warning instead of implying the new layout was fully validated.

### Retail processing order

1. Parse CSV with existing BOM, quoting and embedded-newline support. Normalize header whitespace, case and underscores; reject conflicting duplicate headers.
2. Identify a retail row. Normalize status and read the selected quantity field before requiring fields irrelevant to a skipped row.
3. If Order Status is `Cancelled` or `Canceled`, skip the row. Count it as cancelled even if its quantity is also zero.
4. Otherwise, if the valid quantity is zero, skip it and count it as zero-quantity. Neither intentional skip makes an otherwise complete basket truncated.
5. Validate positive quantity, order ID, date, currency and canonical product usability. Preserve valid siblings when another row fails; associate the error with its order when possible.
6. `Closed` plus `Shipped`, or a compound shipment value containing only repeated `Shipped` tokens joined by `and`, is normal product evidence and gets no unknown-status warning. Retain existing supported normal statuses. Do not interpret Closed alone as payment confirmation.
7. Other positive-quantity statuses remain explicitly flagged for manual review; do not silently treat mixed or unknown shipment states as fully shipped. Matching remains manual when the amount is unknown.
8. Group retained physical rows by order. Keep distinct row occurrences and quantities; do not collapse products merely because ASIN/name/price matches. Deduplicate exact whole-file repeats as today. Apply existing bounds and persisted truncation flags.

### Refund processing

Continue using the existing aliases: Order ID, Currency, Refund Amount/Amount Refunded, Refund Date/Refund Completion Date, and Payment Status/Status. The supplied Refund Details layout already fits these aliases; preserve it rather than replacing it with speculative money calculations.

Only completed records produce positive, integer-minor-unit refund evidence. Preserve strict currency/decimal validation and the existing `:refund` identities. Do not sum Direct Debit Refund Amount with Refund Amount or multiply a refund amount by Quantity without established semantics. A refund is not necessarily a bank credit: keep explicit transaction selection and do not create credits automatically. Product scope remains unknown unless a later feature can establish the returned items unambiguously.

Pending/non-completed refunds are skipped with visible counts. Identical-looking refunds in separately selected partial files remain ambiguous: require all parts together and manual review rather than inventing identity. A malformed refund row must not mark an unrelated, complete retail basket from the same order as shortened; only omitted retail product rows affect that basket's completeness.

### Parser result and review screen

Keep `parseAmazonCsvPurchases(files, options)` and its draft/issue interfaces. Extend its result with:

```ts
skipped: {
  cancelledRetailRows: number;
  zeroQuantityRetailRows: number;
  incompleteRefundRows: number;
}
```

Each skipped row has one primary reason, using the processing order above. These counts are import-session information, not database columns. Keep errors and warnings distinct from normal skips. Show included basket/refund counts, skip counts, and existing error/warning counts before paginated results. Known-order problems remain visible beside their basket; the issue inspector must remain reachable without attaching anything.

Cancelled and zero-quantity retail rows are normal informational skips, not warnings. Retain the current warning for a non-completed refund and also increment its skip count, so legacy refund behavior is not silently relaxed. Compute these counts after exact-file deduplication.

Keep the current account/date/payee search and explicit selection. Known refund amount/currency can produce exact-amount nearby candidates; unknown retail amounts do not become invented totals or preselected matches. Amazon order IDs are not assumed to appear in bank transaction descriptions.

## How it fits the current database

The path remains: extracted CSV → normalized session preview → explicit choice of an existing Actual transaction → guarded note update → normal Auto-categorize consent/review/apply.

- Actual's existing `transactions.id` identifies the selected ledger row; the export does not supply or replace it.
- Append or update the existing v1 Amazon section inside `transactions.notes`. Store order ID, event date, currency, optional source amount, quantity-bearing summary and optional truncation footer. Do not store the raw export, photographs or sensitive unused columns.
- Reuse `finance/amazon/apply-purchase-note` with `expectedBudgetId`, `expectedTargetFingerprint`, `transactionId` and `draft`. No direct SQL write or new financial mutation command is needed.
- Reimport keeps existing source keys. An unchanged section is a no-op; corrected quantities/products are an explicit reviewed replacement. Keep personal notes byte-for-byte and use native Undo.
- Do not backfill or erase existing notes automatically. An older incorrectly attached cancelled-only order requires explicit user correction in the notes editor; this patch does not add a bulk deletion workflow.
- Auto-categorize continues extracting only bounded, sanitized marked purchase evidence after consent. IDs and unrelated notes remain excluded; editing the note invalidates pending proposals. Notes follow the user's existing Actual synchronization configuration.

No schema migration is required. For illustration, a synthetic physical basket uses the current format:

```text
[amazon-purchase v1 csv:000-0000000-0000001:order]
Order: 000-0000000-0000001
Event date: 2026-11-10
Currency: USD
Amount: Unknown
Summary: Blue pens (quantity 2); Notebook
[/amazon-purchase]
```

## Review focus

Pin cancellation/zero precedence, conflicting quantity aliases, mixed shipment statuses, malformed refund rows sharing a retail order, and partial reimports. None may silently alter financial fields or remove personal notes. The tasks below include these cases.

## Implementation tasks

### Task 1: Correct source normalization and eligibility

**Files:** `packages/loot-core/src/shared/finance/amazon-csv-purchases.ts`, its `.test.ts`, and synthetic fixtures under `packages/loot-core/src/shared/finance/test-fixtures/amazon-purchase-datasets/`.

**Produces:** the existing draft/issue result plus the exact skipped counters above. No change to `AmazonPurchaseDraft`, note format, or database schema.

- [ ] Write failing fixtures using both full supplied header layouts, with synthetic values only. Assert Original Quantity 2/4/5 is retained; cancelled-positive and cancelled-zero rows skip once; closed-zero rows skip; valid siblings survive; Closed/Shipped and Closed/Shipped-and-Shipped do not warn; unknown states still warn.
- [ ] Add strict tests for disagreeing quantity aliases, invalid quantities, old Quantity-only inputs, ISO timestamps, completed versus pending refunds, refund precision, and a bad refund sharing a complete retail order without changing its truncation flag.
- [ ] Run `corepack yarn workspace @actual-app/core run test:node src/shared/finance/amazon-csv-purchases.test.ts` and verify the new expectations fail for the identified gaps.
- [ ] Implement alias selection, ordered row filtering, narrow status handling and skip counters; scope retail incompleteness to failed retail rows.
- [ ] Rerun the focused test and the existing realistic-dataset tests. Require all supported legacy cases to stay green; commit the scoped parser/fixture change.

### Task 2: Make the corrected import understandable and persist safely

**Files:** `packages/desktop-client/src/components/modals/AmazonEmailNotes.tsx` and its `.test.tsx`, `packages/desktop-client/e2e/native-finance-workflows.test.ts`, `README.md`, and `docs/project/amazon-purchase-notes-progress.md`.

**Consumes:** Task 1 result. **Produces:** translated session counts and an end-to-end corrected note/AI flow; existing note-apply and categorization contracts remain unchanged.

- [ ] Add a failing UI test for counts that distinguish normal skips from warnings/errors on page one. Confirm cancelled/zero-only orders produce no attachable purchase card and valid baskets remain reachable after pagination. Do not remove or hide existing bank transactions.
- [ ] Show skip counts and explain the two input files, all-parts upload, manual matching and excluded file types. Do not add a second app, persistent queue or extra approval framework.
- [ ] Add a synthetic browser flow using Original Quantity, a cancelled sibling, a zero-only order and one completed refund. Attach to demo transactions, reload, reimport without duplicate blocks, and verify quantity text and private-note preservation. Before categorization, assert bank amounts/categories remain unchanged by import; then check consented sanitized evidence, category apply/Undo and note Undo independently.
- [ ] Run focused UI tests and the Amazon Playwright cases against a production build with a mocked provider. Inspect desktop/narrow layout; commit the UI/tests/docs change.

### Task 3: Verify the exact export and close the change

- [ ] Repeat the supplied-export dry-run locally, without database writes or provider requests. Independently derive eligible order IDs and quantity totals from the source; compare them with previews. Verify completed refunds remain present, known normal status warnings disappear, and skip counters reconcile without double counting. Keep real-data counts/results private, not in fixtures or public logs.
- [ ] Run `corepack yarn typecheck`, scoped lint/format checks, the focused core/UI suites, `corepack yarn build:browser --skip-translations`, and all Amazon browser workflows. No paid model call or real-ledger write is part of acceptance.
- [ ] Obtain one independent review focused on dropped/duplicated rows, quantity accuracy, identity, personal-note preservation and source-to-provider privacy. Route concrete findings to the original implementer; record nonblocking refinements and move on.
- [ ] Record tested headers and remaining limitations, publish the scoped PR, and hand off for merge approval. Rollback is the code change plus native Undo for explicitly applied note changes; no database rollback migration exists or is needed.

## Delivery boundary

This is a compatibility patch, not a database redesign. Existing parsing and note/AI machinery are reused. Real-ledger imports and digital support remain out of scope.
