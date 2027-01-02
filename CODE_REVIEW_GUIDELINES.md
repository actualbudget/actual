# CODE_REVIEW_GUIDELINES.md - Guidelines for LLM Agents Performing Code Reviews

This document provides specific guidelines for LLM agents performing code reviews on the Actual Budget codebase. These guidelines help maintain code quality, consistency, and follow the project's design principles.

## Scope

**One problem per PR, with no unrelated changes.**

Flag any change the PR does not need in order to solve its stated problem:

- Drive-by refactors, renames, reformatting, and files committed by accident
- Code moved to a shared location that only one caller uses
- Fixes for other bugs, which belong in their own PR

## Simplicity

**The size of the change should match the size of the problem.**

- Ask for a simpler solution when a small fix adds a lot of code
- Push back on complex handling for extremely unlikely edge cases
- Ask for hard-to-follow logic to be extracted into a well-named function or hook

## Inline Comments

**Do NOT approve code that adds new inline comments.**

They mostly explain workarounds, which keeps the workaround in place. Instead, ask for:

- Simpler code, clearer names, or a well-named function
- The reasoning to go in the PR description

JSDoc on exported APIs and a one-line link to an upstream bug are fine. So are lint and TypeScript directives, when the suppression rules below allow them. Leave existing comments alone unless the change makes them wrong.

## New Dependencies

**Every new dependency needs a clear justification.**

The PR should explain what the dependency solves and why it cannot reasonably be done with existing dependencies or a small amount of local code. Also check that the package is actively maintained, and what it adds to the web and API bundle sizes.

## Bugs in Dependencies

**Fix library bugs upstream first.**

If the root cause is in a third-party library, check whether a newer version already fixes it. If not, ask for an upstream issue or PR before accepting a workaround or patch here.

## Bank-Specific Logic

**Logic for a single bank belongs in that bank's adapter.**

Flag bank-specific conditions in shared bank sync code, and new settings that make users work around one bank's behavior. Adapters live in the `banks/` folder of each provider that has them, e.g. `packages/sync-server/src/app-enablebanking/banks/`.

## Settings Proliferation

**Do NOT add new settings for every little UI tweak.**

Actual Budget follows a design philosophy that prioritizes simplicity and avoids settings bloat. Before introducing code that adds new settings:

- Consider if the UI tweak can be achieved through existing theme/design tokens
- Evaluate whether the setting provides meaningful value to users
- Check if the change aligns with Actual's design guidelines
- Prefer hardcoded values or theme-based solutions over adding user-facing settings

## TypeScript Strict Mode Suppressions

**Do NOT approve code that adds new `@ts-strict-ignore` comments.**

The project uses strict TypeScript checking via `typescript-strict-plugin`. Adding `@ts-strict-ignore` comments undermines type safety. Instead, review should encourage:

- Fixing the underlying type issue
- Using proper type definitions
- Refactoring code to satisfy strict type checking
- Only in exceptional cases, document why strict checking cannot be applied and seek alternative solutions

## Linter Suppressions

**Do NOT approve code that adds new `eslint-disable` or `oxlint-disable` comments.**

Linter rules are in place for good reasons. Instead of suppressing them:

- Fix the underlying issue
- If the rule is incorrectly flagging valid code, consider if the code can be refactored
- Only approve suppressions if there's a documented, exceptional reason

## Type Assertions

**Prefer `x satisfies SomeType` over `x as SomeType` for type coercions.**

The `satisfies` operator provides better type safety by:

- Ensuring the value actually satisfies the type (narrowing)
- Preserving the actual type information for better inference
- Catching type mismatches at compile time

**Exception:** If you truly need to assert a type that TypeScript cannot verify (e.g., runtime type guards), use `as` and ask for the PR description to explain why it's safe.

## Avoiding `any` and `unknown`

**Flag code that uses `any` or `unknown` unless absolutely necessary.**

The use of `any` or `unknown` should be rare and well-justified. Before approving:

- Require explicit justification for why the type cannot be determined
- Suggest using proper type definitions or generics
- Consider if the type can be narrowed or properly inferred
- Look for existing type definitions in `packages/loot-core/src/types/`

Only approve `any` or `unknown` if there's a documented, exceptional reason (e.g., interop with untyped external libraries, gradual migration).

## Internationalization (i18n)

**All user-facing strings must be translated.**

The project has custom ESLint rules (`actual/no-untranslated-strings`) that enforce i18n usage, but reviewers should actively flag untranslated strings:

- Use `Trans` component instead of `t()` function when possible
- All text visible to users must use i18n functions
- Flag hardcoded strings that should be translated

## Test Coverage

**A bug fix needs a test that fails without the fix.**

- Flag tests that would still pass if the fix were reverted
- Prefer unit or integration tests over e2e tests for small UI quirks; e2e tests are expensive to run and keep stable
- Do not export something only so that a test can reach it

## Test Mocking

**Minimize mocked dependencies; prefer real implementations.**

When reviewing tests, encourage the use of real implementations over mocks:

- Prefer real dependencies, utilities, and data structures
- Only mock when the real implementation is impractical (e.g., external APIs, file system in unit tests)
- Ensure mocks accurately represent real behavior

Over-mocking makes tests brittle and less reliable. Real implementations provide better confidence that code works correctly.

## Financial Number Typography

Standalone financial numbers should have tabular number styles applied.

- Standalone financial numbers should be wrapped with `FinancialText` or `styles.tnum` should be applied directly if wrapping is not possible

## Related Documentation

- See [AGENTS.md](./AGENTS.md) for general development guidelines
- See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines
- Community documentation: [https://actualbudget.org/docs/contributing/](https://actualbudget.org/docs/contributing/)
