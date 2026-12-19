# 07: Deploy button and README

**What to build:** the README's Deploy to Cloudflare button deploys wishbox on the free plan, asking only for the plain variables, and the README walks through the three steps: deploy, GitHub sign-in guided by the page, connect clients. See the spec's "Configuration" decision and Further Notes.

**Blocked by:** 04, 06

**Status:** ready-for-agent

- [ ] The deploy form offers `ALLOWED_EMAILS`, `RETENTION_DAYS` and `WISHBOX_INSTRUCTIONS` with one-line descriptions (`cloudflare.bindings` in the package manifest)
- [ ] No GitHub or Google secret appears in `.dev.vars.example` / `.env.example`, so the form doesn't ask for them
- [ ] README: what wishbox is, the button, the three steps, the trigger words, retention, updating with Sync fork, local development, license
- [ ] The dry-run deploy bundle in `npm run check` passes with the final config
