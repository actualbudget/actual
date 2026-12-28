# PR and Commit Rules for AI Agents

This file lists the PR and commit rules you have to apply yourself.

## Pull Request Rules

### Draft PRs

Open a PR as a draft while the work is still in progress, and mark it ready for
review once it is done.

### PR description

Use the PR template (`.github/PULL_REQUEST_TEMPLATE.md`) as the body and keep
every heading. A hook checks the body when you create the PR through the
GitHub MCP tool, and CI checks it on the PR itself however it was created.

- **Leave the "Human Summary" section empty.** The human author writes it in
  their own words; CI fails the PR until it is filled in.
- **You may write the "Description" and "Testing" sections**, but keep them to
  150 words in total. "Description" says what changed. "Testing" is numbered
  steps a maintainer can follow to see the change for themselves — where to go,
  what to click or run, what they should see — not a list of the commands you
  ran.

### Proof is mandatory

**Every PR that changes app code must prove that it works** in the "Proof"
section, so maintainers do not have to test it by hand. Follow the
`proving-actual-changes` skill
(`.claude/skills/proving-actual-changes/SKILL.md`).

## Do not create GitHub issues

**Agents must never create GitHub issues.** Filing an issue is a human
decision — neither the GitHub MCP tools (`issue_write` with method `create`)
nor the `gh` CLI (`gh issue create`) may be used to open one; agent hooks
block both. If you believe an issue should exist, share the proposed title
and body with the user and let them file it. Updating existing issues (and
commenting on them) remains allowed.

## Don't ask to work on an issue — just send a PR

We do not assign issues to anyone. **Never comment on an issue asking to be
assigned, or asking whether you may work on it.** If you want to work on
something, open a PR for it. If there is an issue for it, link it: use
`Fixes #1234` if the PR resolves it, or `Relates to #1234` if it only covers
part of it. This applies to larger changes too: just send the PR.

## GitHub comment, review and issue prefix

**Prefix everything you post to GitHub with the robot emoji 🤖** — pull-request
and issue comments, pull-request reviews (including inline review comments), and
the title and body of issues you edit. This keeps agent-authored content
visibly marked. PR titles and commit messages take no prefix.

Write the text normally; just make sure 🤖 is the first character (for issues,
on both the title and the body).

This applies only to comments **you** author — bots like CodeRabbit post under
their own identity and are not affected.
