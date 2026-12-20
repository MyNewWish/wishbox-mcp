---
description: Release main to the release branch, which Cloudflare deploys
---

Release wishbox: move the `release` branch to the tip of `main`. Cloudflare builds and deploys every push to `release`, so this deploys the owner's Worker.

1. Fetch `origin`. Stop if the working tree has changes, or if local `main` differs from `origin/main`.
2. Stop if `origin/release` is not an ancestor of `origin/main`: a release is only ever a fast-forward.
3. Run `npm run check`; stop if it fails.
4. Check the latest CI run for `origin/main`'s commit with `gh run list --branch main --limit 1`; stop unless it finished with success.
5. Show what would be released: `git log --oneline origin/release..origin/main`, and say whether any file in `migrations/` changed (a migration runs on the real database on the first request). If nothing would be released, say so and stop.
6. Ask the user to confirm the release, naming the commit it moves `release` to.
7. After a yes, run `git push origin origin/main:refs/heads/release` (no force) and report the new `release` commit. Remind the user that Cloudflare's build log shows the deploy.
