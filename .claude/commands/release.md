Release a new version of the Diagramix VS Code extension.

Usage: /release <version>   e.g. /release 0.0.5

Steps:

## 0. Update docs
- Update README.md to reflect any new features or changed behaviour since the last release.
- Update CLAUDE.md to reflect any architecture or flow changes.

## 1. Build
- Run `npm run build` and confirm it succeeds with no errors.

## 2. Bump version
- Set `"version"` in `package.json` to the version given in the command argument.

## 3. Commit and PR
- Stage: `package.json`, `README.md`, `CLAUDE.md`, `src/**`, `dist/**`
- Commit message: `Release v<version>`
- Push to a new branch named `release/v<version>`
- Open a PR from that branch to `main` using `gh pr create`
- Merge the PR with `gh pr merge --squash --auto`
- Wait for the merge to complete, then `git checkout main && git pull`

## 4. Tag
- Create and push an annotated tag: `git tag -a v<version> -m "v<version>" && git push origin v<version>`
- This triggers the GitHub Actions release workflow.

## 5. Build VSIX
- Run `npx vsce package` to produce `diagramix-<version>.vsix` locally.
- Remind the user to upload it to the VS Code Marketplace manually.
