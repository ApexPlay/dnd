---
name: ship
description: Commit Dungeon Hearth changes, push to main, and confirm the live site really serves them. Use after finishing any change, or when the live site looks out of date.
---

# Ship to the live site

GitHub Pages serves `main`: a push goes live, but the deployment can fail after a successful push.

1. `npm test`. Stop if anything fails.
2. Commit. From another branch, merge into `main`. `git pull --ff-only` if the remote moved.
3. `git push origin main`
4. `node .claude/skills/ship/check-live.mjs` (run it in the background; it can take a few minutes).

It exits 0 only when the deployment of `HEAD` succeeded and the live files match the local ones.

**If the deployment failed** with "Deployment failed, try again later", that is GitHub's side. Start a new one
with `git commit --allow-empty -m "Redeploy"` and push, then check again. If the build step failed instead,
read the run's annotations and fix the cause.
