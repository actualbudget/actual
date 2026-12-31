---
title: Contributing to Actual Budget
---

So, you want to get stuck in and help out with existing issues in Actual Budget or develop a feature of your own. That's great and we really appreciate it!
We have created this document to signpost you to some of the key areas that will be of interest when developing for Actual Budget.

As always, if you need any help or want something clarified, jump into the Discord and we will try our best to help you out.

### Expectations

If you want to work on an improvement or feature - big or small - just submit a PR. If you don't have the necessary skills to build it yourself, open an issue instead.

We aren't going to take every single little change. Don't be offended if we close your PR. In order for the project to stay healthy, we need to guard our bandwidth and also only take changes that align with Actual.

Here are some initial guidelines for how contributions will be treated:

- The mental health of the maintainers will be prioritized above all else. If this means some things get lost and PRs are unreviewed because maintainers are spending time with family or on themselves, we celebrate that.

- Multiple maintainers are key to this being a healthy project. Currently a few people have maintainer rights (see list below). We are actively looking for more people to come on as maintainers. If nobody steps up, expect less activity on this project.

- An open PR does not automatically deserve time for a full review and acceptance. It's up to the PR author to convince the maintainers that the change is good and worth reviewing. This involves a clear description for why the change is being made, detailing the tradeoffs.

- We especially welcome improvements in automation: creating GitHub actions to automatically generate builds, making the release process easier, etc.

### Main Contributors

(sorted alphabetically)

- @jfdoming
- @MatissJanis
- @matt-fidd
- @MikesGlitch
- @tabedzki
- @tim-smart
- @UnderKoen
- @youngcw

### Alumni

(sorted alphabetically)

- @albertogasparin
- @alecbakholdin
- @carkom
- @j-f1
- @jlongster
- @joel-jeremy
- @Kidglove57
- @lelemm
- @rich-howell
- @RubenOlsen
- @shaankhosla
- @shall0pass
- @teprifer
- @trevdor
- @twk3

### Getting Started

Before you begin contributing, make sure you have your development environment set up:

1. **Set up your development environment**: Follow the [Development Setup Guide](./development-setup.md) to install prerequisites and get started.
2. **Understand the codebase**: Review the [Project Structure](./project-details/index.md) to understand how the codebase is organized.
3. **Learn the coding conventions**: Read the [Code Style Guide](./code-style.md) to understand our coding standards.
4. **Familiarize yourself with testing**: Check out the [Testing Guide](./testing.md) to learn how to write and run tests.

### Development Workflow

When making changes to Actual, follow this workflow:

1. **Read relevant files**: Understand the current implementation before making changes.
2. **Make focused, incremental changes**: Keep changes small and focused on a single feature or bugfix.
3. **Run type checking**: Always run `yarn typecheck` before committing to catch type errors.
4. **Run linting**: Run `yarn lint:fix` to ensure code follows style guidelines.
5. **Run relevant tests**: Run tests for the code you've changed (`yarn test` for all tests, or workspace-specific commands).
6. **Fix any issues**: Address any type errors, linter errors, or test failures before submitting your PR.

For more details, see the [Development Setup Guide](./development-setup.md) and [Testing Guide](./testing.md).

### The Project Layout

The layout of the codebase in Actual Budget takes a bit of getting used to and finding things at first can be a little tricky. We have put together a help [document](./project-details/index.md) that shows the structure of the project. While this isn't 100% complete it will give you a good starting point for your development.

### Working on Existing Issues

Existing issues are a good place to start, especially if you want to contribute to Actual Budget but don't know where to start, some of the things to be aware of are:

1. All issues are open to be worked on by anyone.
2. Working on the highest rated [feature requests](https://github.com/actualbudget/actual/issues?q=label%3A%22needs+votes%22+sort%3Areactions-%2B1-desc+) would also be appreciated.
3. We do not assign issues to specific people, so there is no need to ask to be assigned or to ask whether you can work on an issue. If you want to work on something, just open a PR.

### Submitting an Idea for Something you Want to Work On

Okay, so you have an idea for something that you think would be great in Actual Budget, but how do you pitch it to the community so that all your hard work is not wasted?

Start the discussion by opening a PR, whether the change is small or large. There is no need to ask for permission or to be assigned first. The maintainers will discuss the approach with you on the PR to make sure it fits well both with the technical and ideological architecture of the project.

### Submitting a Pull Request

If you have started implementing a new feature or bugfix please open a PR so others know that you are working on that task. This helps to not have duplicate work.

When you open a PR please remember to do the following:

- If applicable, please link the issue or feature request ticket. The easiest way to do this is by adding the text `Fixes #<ticket_number>` in the PR description if the PR resolves the issue, or `Relates to #<ticket_number>` if it only covers part of it.
- Prove that your change works. Verify it in a real browser and add a before and an after screenshot, or a video, to the Proof section of the PR description. PRs that change the app without proof are not reviewed.
- Add a release note. These notes get used when generating the full release note at the next release. Pull requests that only change documentation should not include one.
- Open your PR as a draft while you are still working on it, and mark it as ready for review once it is ready for maintainers. Drafts are labeled as work in progress automatically, and are closed after two weeks without activity.
- Sometimes it can take some time for the maintainers to review your PR for approval. Please keep your PR up to date with the current master branch by merging or rebasing until your PR gets merged.

### Writing Good Release Notes

Before creating your pull request, run the command `yarn generate:release-notes`. This will guide you through the steps necessary for creating a release note for your change. You will be asked the following questions:

1. Comma-separated GitHub username(s) - your GitHub username, or if multiple people are involved, you can specify them all (e.g. `username1, username2`)
2. Filename slug - a short descriptive slug used as `upcoming-release-notes/<slug>.md`. Auto-filled from your branch name (or PR title if one is detected).
3. Release Note Type - this will give you a select field with 4 options from the "Valid categories" section below
4. Brief Summary - this is a short summary of your changes.

For a better experience with the release note generation script, consider installing [the official GitHub CLI](https://github.com/cli/cli) and running `gh auth login`. This will allow the script to automatically fill in some information like your GitHub username and current PR information if you've already opened one from a fork you created.

Create a Markdown file in the upcoming-release-notes directory of the repository you're contributing to. Pick a short, descriptive filename (e.g. `add-payee-autocomplete.md`); the PR link in the published changelog is resolved automatically when the release is generated, so you don't need to know the PR number. Numeric filenames like `1234.md` also remain valid. The file should contain front matter with a category key (defining which header to put the entry under) and an authors key (defining the author of the entry). The body of the file should contain the changelog entry. Keep it short and clear — ideally one sentence, and also non-technical (unless the category is "Maintenance"). Copy-paste the template below to get started!

```markdown
---
category: Features
authors: [YourGitHubUsername]
---

Add option to include exchange rate multiplier during import
```

Valid categories:

- `Features`: New features
- `Enhancements`: Improvements to existing features
- `Bugfixes` (or `Bugfix`): Bug fixes
- `Maintenance`: Internal changes that don't directly affect users

The `authors` key should be an array with the GitHub usernames of the people who contributed to the PR. In most cases, this should just be you but you can add multiple people if needed.

Try to phrase your message as a command, e.g. "Add option to include exchange rate multiplier during import" rather than "Added option to include exchange rate multiplier during import" or "Adds option to include exchange rate multiplier during import." Generally your message should match the PR title, but you can change it if you think it's more clear.

### The Design Strategy Of Actual

The goal of the UI is to be minimalistic, but expose more advanced features progressively as the user interacts with the product (for example: the notes button is not visible by default if an account has no notes, but it becomes persistent visible if there are notes). We advocate for a similar approach in other places too. We are against adding a button/user setting for every little piece of UI (sizes, paddings, margins, etc.) as that goes against this simple design philosophy.

The settings screen needs to also remain a place where core settings lives, we don't really want to have a myriad of options in here for each and every setting within the UI, doing that makes the code un-manageable for future contributors and clutters up and confuses things for the users of Actual Budget.

## Additional Resources

- [AI Usage Policy](./ai-usage-policy.md) - What we expect when you use AI tools to contribute
- [Development Setup](./development-setup.md) - Set up your development environment
- [Testing Guide](./testing.md) - Learn about testing strategies and how to run tests
- [Code Style Guide](./code-style.md) - Coding conventions and style guidelines
- [Troubleshooting](./troubleshooting.md) - Common issues and solutions
- [Project Structure](./project-details/index.md) - Understanding the codebase organization
