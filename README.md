# SSN Coding Club Monorepo

[![CI](https://github.com/blackscythe123/CC-Website-2026/actions/workflows/content-ci.yml/badge.svg?branch=main)](https://github.com/blackscythe123/CC-Website-2026/actions/workflows/content-ci.yml)
[![Website](https://img.shields.io/badge/website-ssncc.in-111?style=flat-square)](https://ssncc.in)
[![CMS Studio](https://img.shields.io/badge/write-cms.ssncc.in-111?style=flat-square)](https://cms.ssncc.in)
<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->
[![All Contributors](https://img.shields.io/badge/all_contributors-18-orange.svg?style=flat-square)](#contributors)
<!-- ALL-CONTRIBUTORS-BADGE:END -->

The website of **SSN Coding Club (CC)**: a main site, eight vertical portals and **CMS Studio**, a Git-backed content studio. There is **no database**: every article, event, role and image lives in this repository, and every change goes through a pull request.

- **Want to write or edit content?** Use [CMS Studio](https://cms.ssncc.in); no Git needed.
- **Want to change the code?** Start with [CONTRIBUTING.md](CONTRIBUTING.md).
- The rules every contributor and AI assistant must follow are in [`CLAUDE.md`](CLAUDE.md). This README is the overview.

---

## Sites

Addresses come from [`content/club/portals.json`](content/club/portals.json) and [`content/club/site.json`](content/club/site.json). The sites live on `ssncc.in` (Vercel team `ssncc1`, DNS on Cloudflare); each app's Vercel project is listed in [`.github/vercel-projects.json`](.github/vercel-projects.json).

| App | Folder | Address | Vercel project |
|---|---|---|---|
| Main site | `apps/main-portal` | https://ssncc.in | `ssncc-main` |
| CMS Studio | `apps/cms-studio` | https://cms.ssncc.in | `ssncc-cms` |
| AI / ML | `apps/ai-ml-portal` | https://ai.ssncc.in | `ssncc-ai-ml` |
| AR, VR & Game Dev | `apps/ar-vr-portal` | https://arvr.ssncc.in | `ssncc-ar-vr` |
| Competitive Programming | `apps/cp-portal` | https://cp.ssncc.in | `ssncc-cp` |
| Cyber Security | `apps/cybersecurity-portal` | https://cybersecurity.ssncc.in | `ssncc-cybersecurity` |
| SSN Hacks | `apps/ssnhacks-portal` | https://hacks.ssncc.in | `ssncc-hacks` |
| Design & UI/UX | `apps/design-portal` | https://design.ssncc.in | `ssncc-design` |
| Full Stack | `apps/full-stack-portal` | https://web.ssncc.in | `ssncc-full-stack` |
| Open Source | `apps/oss-portal` | https://oss.ssncc.in | `ssncc-oss` |

`apps/vertical-portal-template` is the starter a new vertical portal is copied from.

**Where things live (and where links go):**
- A **vertical's posts, tracks and home** live on that vertical's portal (`<portal>/posts/<slug>`, `<portal>/tracks/<slug>`). The main site's old `/blog/<vertical>/...` and `/verticals/<slug>` addresses redirect there.
- **Club posts** (announcements) and club pages (people, club events, roadmap, about, join) live on the main site (`/blog/club/<slug>`).
- Every post link is built with one helper, `postUrl(vertical, slug)` from `@coding-club/scrapbook-ui/portals`. A CI test fails on a link built by hand.

---

## How content gets published

```
Writer in CMS Studio ──► pull request on a draft/ or section/ branch ──► CI checks
        ▲                                                                   │
        │                                     green + the right approval ◄──┘
   live in minutes ◄── changed sites redeploy ◄── merged into main by CMS Studio
```

- **Articles and learning tracks** are written in **Write** and **Tracks**, and approved in **Reviews**. Who must approve depends on the author's role (CLAUDE.md §2).
- **Sections** (events, projects, Hall of Fame, resources, leaderboard, roadmap, People and more) are edited in **Sections** and published there. Each vertical switches its sections on and off; the **Club** (main site) does the same in `content/club/sections.json`. Details: CLAUDE.md §4.
- Drafts are kept in the browser (IndexedDB) until submitted, so a crash or power cut loses nothing.

**Who can do what** (full table in CLAUDE.md §2 and §4):

| Role | Can |
|---|---|
| Superadmin | Everything, everywhere |
| Vertical Head | Run their vertical: publish, review, sections, appoint Deputies and Members, grant section access |
| Deputy / Member | Write; Deputies review Member articles; edit the sections a Head granted them |
| PR Head | Edit every entry on the People page |
| Office Bearer | Edit and switch on/off every Club section (not People) |

Roles live in [`content/club/roles.json`](content/club/roles.json) and are managed in CMS Studio → **Team & roles**.

---

## Development

Requires Node 24 and pnpm (enforced).

```bash
pnpm install              # install everything
pnpm dev:portal           # main site on http://localhost:3000
pnpm dev:cms              # CMS Studio on http://localhost:3001
pnpm --filter <app> dev   # any portal, e.g. pnpm --filter cp-portal dev
```

Checks to run before pushing (CI runs all of them):

```bash
pnpm run test:content                     # content schema, slugs, roles, portals, sections
node --test scripts/__tests__/*.test.mjs  # CI rules, links, deploy rules, commit policy
pnpm --filter cms-studio test             # CMS unit and multi-user integration tests
pnpm --filter @coding-club/scrapbook-ui test
pnpm --filter <app> build                 # build one app at a time on Windows
```

**Commits** use `<tag>: <short message>` (feat, fix, chore, docs, refactor, style, test, security, draft), checked by a commit hook and in CI. No AI attribution.

---

## CI/CD

- **Checks** (`.github/workflows/content-ci.yml`): commit policy, content validation, script tests, CMS and shared UI tests, and a build of every app. The Next.js build cache is restored between runs.
- **Deploys** run from GitHub Actions with the Vercel CLI after the checks pass on `main`. Each app deploys only when its own files changed since its last successful deploy (`scripts/lib/affected-apps.mjs`). Docs, CI files, scripts and test-only changes deploy nothing; the live leaderboards never need a deploy.
- **`main` is protected:** changes arrive through pull requests, and any change to code (everything outside `content/`) needs the repository owner's approval. Content changes are published through CMS Studio.

---

## Repository map

| Path | What |
|---|---|
| `apps/` | The main site, the 8 portals, CMS Studio, the portal template |
| `packages/content-schema` | One shared schema for posts, tracks, sections and roles (used by CI, the sites and the CMS) |
| `packages/content-render` | Loads content from disk and renders Markdown, tracks and comments |
| `packages/scrapbook-ui` | The shared site design: portal home, sections, blogs, navigation, link helpers |
| `content/` | All content: `club/` (announcements, people, roles, portals, club sections) and `verticals/<slug>/` |
| `scripts/` | Content validation, deploy rules, commit policy and their tests |
| `docs/` | Design notes and test reports |

---

## Contributing

Posts, tracks and sections are written in [CMS Studio](https://cms.ssncc.in). Code changes go through a pull request: see [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and commit rules. Everyone follows the [Code of Conduct](CODE_OF_CONDUCT.md); report security problems privately as described in [SECURITY.md](SECURITY.md).

## Contributors

Everyone who has shaped this site: code, writing, reviews, tests and the infrastructure behind it. The list follows the [all-contributors](https://allcontributors.org) format ([key to the emoji](https://allcontributors.org/docs/en/emoji-key)) and updates itself every day.

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/blackscythe123"><img src="https://avatars.githubusercontent.com/u/200915813?v=4?s=100" width="100px;" alt="simiyon"/><br /><sub><b>simiyon</b></sub></a><br /><a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=blackscythe123" title="Code">💻</a> <a href="#content-blackscythe123" title="Content">🖋</a> <a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=blackscythe123" title="Documentation">📖</a> <a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=blackscythe123" title="Tests">⚠️</a> <a href="#infra-blackscythe123" title="Infrastructure">🚇</a> <a href="#design-blackscythe123" title="Design">🎨</a> <a href="https://github.com/blackscythe123/CC-Website-2026/pulls?q=is%3Apr+reviewed-by%3Ablackscythe123" title="Reviewed Pull Requests">👀</a> <a href="#maintenance-blackscythe123" title="Maintenance">🚧</a> <a href="#projectManagement-blackscythe123" title="Project Management">📆</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Isha666"><img src="https://avatars.githubusercontent.com/u/186867175?v=4?s=100" width="100px;" alt="Isha Venkataraman"/><br /><sub><b>Isha Venkataraman</b></sub></a><br /><a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=Isha666" title="Code">💻</a> <a href="#content-Isha666" title="Content">🖋</a> <a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=Isha666" title="Documentation">📖</a> <a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=Isha666" title="Tests">⚠️</a> <a href="#infra-Isha666" title="Infrastructure">🚇</a> <a href="#design-Isha666" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/amdravidranjan"><img src="https://avatars.githubusercontent.com/u/219494675?v=4?s=100" width="100px;" alt="Dravid Ranjan A M"/><br /><sub><b>Dravid Ranjan A M</b></sub></a><br /><a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=amdravidranjan" title="Code">💻</a> <a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=amdravidranjan" title="Tests">⚠️</a> <a href="#design-amdravidranjan" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Itz-mehanth"><img src="https://avatars.githubusercontent.com/u/139177172?v=4?s=100" width="100px;" alt="Mehanth T"/><br /><sub><b>Mehanth T</b></sub></a><br /><a href="https://github.com/blackscythe123/CC-Website-2026/commits?author=Itz-mehanth" title="Code">💻</a> <a href="#content-Itz-mehanth" title="Content">🖋</a> <a href="#design-Itz-mehanth" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/FlashGrey3000"><img src="https://avatars.githubusercontent.com/u/89334701?v=4?s=100" width="100px;" alt="Flashgrey"/><br /><sub><b>Flashgrey</b></sub></a><br /><a href="#content-FlashGrey3000" title="Content">🖋</a> <a href="https://github.com/blackscythe123/CC-Website-2026/pulls?q=is%3Apr+reviewed-by%3AFlashGrey3000" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Ramcharan-Swaminathan"><img src="https://avatars.githubusercontent.com/u/139494941?v=4?s=100" width="100px;" alt="Ramcharan S"/><br /><sub><b>Ramcharan S</b></sub></a><br /><a href="#content-Ramcharan-Swaminathan" title="Content">🖋</a> <a href="https://github.com/blackscythe123/CC-Website-2026/pulls?q=is%3Apr+reviewed-by%3ARamcharan-Swaminathan" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/sandhyadayanithi"><img src="https://avatars.githubusercontent.com/u/214626982?v=4?s=100" width="100px;" alt="Sandhya"/><br /><sub><b>Sandhya</b></sub></a><br /><a href="#content-sandhyadayanithi" title="Content">🖋</a> <a href="https://github.com/blackscythe123/CC-Website-2026/pulls?q=is%3Apr+reviewed-by%3Asandhyadayanithi" title="Reviewed Pull Requests">👀</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/AvGeeky"><img src="https://avatars.githubusercontent.com/u/112182195?v=4?s=100" width="100px;" alt="Saipranav"/><br /><sub><b>Saipranav</b></sub></a><br /><a href="#content-AvGeeky" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/gautham-gln"><img src="https://avatars.githubusercontent.com/u/202831931?v=4?s=100" width="100px;" alt="Gautham Narayan G"/><br /><sub><b>Gautham Narayan G</b></sub></a><br /><a href="#content-gautham-gln" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Shailesh926"><img src="https://avatars.githubusercontent.com/u/157290223?v=4?s=100" width="100px;" alt="Shailesh926"/><br /><sub><b>Shailesh926</b></sub></a><br /><a href="#content-Shailesh926" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Shivaprakash-NP"><img src="https://avatars.githubusercontent.com/u/177909871?v=4?s=100" width="100px;" alt="shiva___np"/><br /><sub><b>shiva___np</b></sub></a><br /><a href="#content-Shivaprakash-NP" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/root-sarvesh"><img src="https://avatars.githubusercontent.com/u/62554695?v=4?s=100" width="100px;" alt="Sarvesh K P"/><br /><sub><b>Sarvesh K P</b></sub></a><br /><a href="#content-root-sarvesh" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/slimycashcodes"><img src="https://avatars.githubusercontent.com/u/130126170?v=4?s=100" width="100px;" alt="Rahul Suresh"/><br /><sub><b>Rahul Suresh</b></sub></a><br /><a href="#content-slimycashcodes" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/R-Sundararajan"><img src="https://avatars.githubusercontent.com/u/189998518?v=4?s=100" width="100px;" alt="R-Sundararajan"/><br /><sub><b>R-Sundararajan</b></sub></a><br /><a href="#content-R-Sundararajan" title="Content">🖋</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Pranvesh-Kun"><img src="https://avatars.githubusercontent.com/u/172109293?v=4?s=100" width="100px;" alt="Pranvesh B"/><br /><sub><b>Pranvesh B</b></sub></a><br /><a href="#content-Pranvesh-Kun" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/shalonjovan"><img src="https://avatars.githubusercontent.com/u/190952582?v=4?s=100" width="100px;" alt="CacCat"/><br /><sub><b>CacCat</b></sub></a><br /><a href="#content-shalonjovan" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Barath-j593"><img src="https://avatars.githubusercontent.com/u/198330371?v=4?s=100" width="100px;" alt="Barath j"/><br /><sub><b>Barath j</b></sub></a><br /><a href="#content-Barath-j593" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.29%"><a href="https://github.com/Amudhan-A"><img src="https://avatars.githubusercontent.com/u/191139368?v=4?s=100" width="100px;" alt="Amudhan-A"/><br /><sub><b>Amudhan-A</b></sub></a><br /><a href="#content-Amudhan-A" title="Content">🖋</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->
<!-- ALL-CONTRIBUTORS-LIST:END -->

Missing someone, or a kind of work (design, ideas, mentoring)? Add it to [`.all-contributorsrc`](.all-contributorsrc) and run `node scripts/contributors.mjs`.
