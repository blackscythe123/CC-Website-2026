# Contributing to the SSN Coding Club website

Thanks for helping. There are two ways to contribute, and most people only need the first one.

| You want to | Use | Git needed? |
|---|---|---|
| Write a post, a learning track, or edit events, projects, People and other sections | [CMS Studio](https://cms.ssncc.in) | No |
| Fix a bug, build a feature, change the design | A pull request to this repository | Yes |

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems go through [SECURITY.md](SECURITY.md), never a public issue.

---

## 1. Content: use CMS Studio

1. Ask your vertical's Head (or a Superadmin) to add you to the team in CMS Studio → **Team & roles**.
2. Accept the GitHub invitation that arrives by email, then sign in at [cms.ssncc.in](https://cms.ssncc.in) with GitHub.
3. Write in **Write**, build tracks in **Tracks**, edit sections in **Sections**. The preview shows exactly what the site will show.
4. Submit. The Studio opens the pull request for you; who has to approve it depends on your role (see the table in [CLAUDE.md](CLAUDE.md), section 2).

Please don't edit files under `content/` by hand for posts or sections. The Studio checks permissions, images and the schema before anything reaches `main`.

**Writing tips**
- A YouTube link alone on its own line becomes a video player.
- Equations: `$x^2$` inside a sentence, or `$$` on its own line, the formula, then `$$` for a centred block. The Equation button in the editor does this for you.
- Images are uploaded with the post, up to 3 MB each.

---

## 2. Code: open a pull request

### Before you start

- For anything bigger than a small fix, [open an issue](https://github.com/blackscythe123/CC-Website-2026/issues/new/choose) first so the work isn't done twice.
- Read [CLAUDE.md](CLAUDE.md). It holds the rules CI enforces. The short version:
  - **No database.** Git is the only store; drafts live in the browser until submitted.
  - **No hardcoded content.** Anything a vertical shows is a CMS section with an empty state, never sample data (CLAUDE.md §4).
  - **Post links** are built with `postUrl(vertical, slug)`, never by hand.
  - **A vertical's own feature** (a demo, a game, a viewer) stays inside `apps/<vertical>-portal/` and goes after `<VerticalPortalHome>` (CLAUDE.md §4).
  - **Every bug fix comes with a test** that fails without the fix, named after the rule it protects (`a_deleted_draft_stays_deleted`, not `fix-123`). Every new rule gets a test or a lint too.

### Set up

Node 24 and pnpm 10 (the version is pinned in `package.json`; `corepack enable` picks it up).

```bash
git clone https://github.com/blackscythe123/CC-Website-2026.git
cd CC-Website-2026
pnpm install              # also installs the commit hooks
pnpm dev:portal           # main site on http://localhost:3000
pnpm dev:cms              # CMS Studio on http://localhost:3001
pnpm --filter <app> dev   # any portal, e.g. pnpm --filter cp-portal dev
```

CMS Studio needs GitHub sign-in settings: copy `.env.example` (at the repository root) to `apps/cms-studio/.env.local` and fill it in. The sites run without it.

### Branches

- Use a short branch named after the change: `fix/event-dates`, `feat/leaderboard-filter`, `docs/contributing`.
- `draft/…` and `section/…` branches belong to CMS Studio. Don't create them by hand.
- Never push to `main`; it only takes pull requests.

### Commits

Commits are checked by a hook on your machine and again in CI.

- Format: `<tag>: <short message>`, under 25 words, optionally with a scope: `fix(cms-studio): keep drafts after sign-out`.
- Tags: `feat`, `fix`, `chore`, `docs`, `refactor`, `style`, `test`, `security`, `draft`.
- Credit a real person who worked with you with `Co-authored-by: Name <their real email>`. No-reply and bot addresses are rejected, and so is any AI attribution.
- Say "Coding Club", "SSN Coding Club" or "CC" for the club's name.

### Checks before you push

CI runs all of these; running them first saves a round trip.

```bash
pnpm run test:content                         # content schema, slugs, roles, portals, sections
node --test scripts/__tests__/*.test.mjs      # repository rules, links, deploys, commit policy
pnpm --filter cms-studio test                 # CMS unit and multi-user tests
pnpm --filter @coding-club/scrapbook-ui test  # shared site design
pnpm --filter <app> build                     # every app you touched
```

On Windows, build one app at a time.

### The pull request

- One change per pull request. Fill in the template: what changed, why, and how you checked it.
- Show your work for anything visual: a screenshot before and after.
- CI (`Validate Content & Build Apps`) must be green. Changes outside `content/` need the repository owner's approval ([CODEOWNERS](.github/CODEOWNERS)).
- Merges are rebase or squash only, so `main` stays a straight line.
- Once merged, only the apps whose files changed redeploy.

---

## Where to ask

- Questions about content or your role: your vertical's Head.
- Questions about the code: open an issue or a [discussion](https://github.com/blackscythe123/CC-Website-2026/discussions).
