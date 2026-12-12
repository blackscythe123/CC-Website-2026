<!-- Posts, tracks and sections are published from CMS Studio (https://cms.ssncc.in), not by pull request. -->

## What changes

<!-- One or two sentences. Link the issue: "Closes #123". -->

## Why

## How I checked it

<!-- What you ran and what you saw. For anything visual, a screenshot before and after. -->

- [ ] `pnpm run test:content`
- [ ] `node --test scripts/__tests__/*.test.mjs`
- [ ] Tests for the packages and apps I touched (`pnpm --filter <name> test`)
- [ ] `pnpm --filter <app> build` for every app I touched
- [ ] Checked it in a browser (say which page)

## Rules (CONTRIBUTING.md)

- [ ] A bug fix comes with a test that fails without it; a new rule comes with a test or a lint
- [ ] No sample or hardcoded content: portal content comes from CMS sections
- [ ] Post links use `postUrl(vertical, slug)`
- [ ] A vertical's own feature stays inside its `apps/<vertical>-portal/`
- [ ] Commits are `<tag>: <short message>` with no AI attribution
