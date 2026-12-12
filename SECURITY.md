# Security policy

## Reporting a problem

**Never open a public issue for a security problem.** Instead:

1. Go to the repository's [Security tab](https://github.com/blackscythe123/CC-Website-2026/security) and choose **Report a vulnerability**. Only the maintainers can read it.
2. If that button isn't there, message a Superadmin (listed in [`content/club/roles.json`](content/club/roles.json)) directly.

Please include what you found, how to reproduce it, and what someone could do with it. You'll hear back within a week. Once it's fixed you'll be credited in the contributors list, unless you'd rather not be.

## What counts

Anything that lets someone do more than their role allows, for example:

- Publishing, approving or merging without the right role, or approving your own work as a Deputy or Member.
- Reading or changing another person's draft.
- Getting at a token, secret or session belonging to CMS Studio or another user.
- Running script in a visitor's browser through a post, a section, a comment or an equation.
- Making a site show content that hasn't been through review.

Spelling mistakes, broken links and design problems are normal bugs: open an issue.

## Supported versions

Only what is live on `ssncc.in` and `cms.ssncc.in`, which is always the latest `main`.
