# Amazon purchase notes progress

The email-to-transaction-notes workflow replaces the separate Amazon evidence database proposal in [PR 85](https://github.com/FPynk/actual/pull/85). [PR 86](https://github.com/FPynk/actual/pull/86) and [PR 87](https://github.com/FPynk/actual/pull/87) were merged into the integration branch. The [physical export compatibility change](amazon-export-format-compatibility-plan.md) adds support for the supplied Order History and Refund Details layouts while preserving the notes-only storage design.

## Local verification

The combined feature passed 102 core tests across eight files, including 19 independently authored realistic-dataset tests; 25 focused UI tests; four browser workflows; the full project typecheck; and the production browser build. The browser flows cover email and CSV attachment, note persistence and privacy, consented categorization, stale previews, category Undo, and legacy Amazon split Undo. No real customer data or paid AI requests were used.

The dataset run found an email-date bug at a midnight timezone boundary. The parser now retains the validated calendar day written in the email. Replayable synthetic files and a hand-written expectation manifest are in `packages/loot-core/src/shared/finance/test-fixtures/amazon-purchase-datasets/`.

The physical export compatibility patch adds synthetic regression cases with the full Order History and Refund Details headers, including quantities, cancelled/zero-quantity skips, normal shipped statuses, and refund errors. The browser workflow covers the corrected preview, note-only attachment, reimport, consented categorization, and Undo. A repeat dry-run of the original archive is still pending; the archive was unavailable during implementation.

## Decisions and limits

- Deliver email support before classic extracted retail/refund CSV. ZIP archives, digital exports and unknown layouts remain unsupported.
- Preserve the superseded database experiment on its old branch; do not merge PR 85.
- Parallel work uses disjoint file ownership. The tests/docs gate was consolidated with final review to reduce repeated review work.
- Without a Message-ID, email identity uses exact message content. Editing a raw file can require manual duplicate cleanup.
- The email-compatibility correction and dataset-discovered date fix were isolated and also included in PR 86 before delivering the dependent CSV change.
- CSV retail baskets use manual matching because an order total is not established as a bank charge. Upload all CSV parts together; importing only part of an order later is a reviewed replacement, not an automatic merge.
- Parsing yields between files and row batches, but not inside a synchronous per-file CSV parse. Inputs remain limited to 10 MiB per file.
- Invalid refund rows no longer mark complete retail baskets from the same order as incomplete.

Remote CI and live-model categorization quality are separate from these local results. Follow the README to launch the same Actual app with `corepack yarn start:actual`.
