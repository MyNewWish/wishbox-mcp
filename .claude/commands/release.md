---
description: Release main to the release branch, which Cloudflare deploys
---

Release wishbox: give `main` a new version, tag it, and move the `release` branch to it. Cloudflare builds and deploys every push to `release`, so this deploys the owner's Worker.

1. Fetch `origin`. Stop if the working tree has changes, or if local `main` differs from `origin/main`.
2. Stop if `origin/release` is not an ancestor of `origin/main`: a release is only ever a fast-forward.
3. Run `npm run check`; stop if it fails.
4. Check the latest CI run for `origin/main`'s commit with `gh run list --branch main --limit 1`; stop unless it finished with success.
5. Show what would be released: `git log --oneline origin/release..origin/main`, and say whether any file in `migrations/` changed (a migration runs on the real database on the first request). If nothing would be released, say so and stop.
6. Read the version in `package.json` and the newest tag (`git describe --tags --abbrev=0`). Propose the next version (semver: patch for fixes, minor for features, major for breaking changes) and ask the user to confirm the release and the version, naming the commits it releases.
7. After a yes: run `npm version <version> --no-git-tag-version`, commit `package.json` and `package-lock.json` as "Version <version>", run `npm run check`, push `main`, and wait for CI on that commit to pass (stop if it fails).
8. Tag that commit `v<version>` (`git tag -a v<version> -m "wishbox <version>"`), push the tag, then run `git push origin main:refs/heads/release` (no force). Report the tag and the new `release` commit, and remind the user that Cloudflare's build log shows the deploy.
