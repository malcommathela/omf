# Dependency and license review

## 1. Scope and methodology

This document records a point-in-time, reproducible review of the OneMealForward npm dependency tree and GitHub Actions workflows at the reviewed commit below. It covers direct and transitive npm packages, their licenses and integrity hashes, `npm audit` results, outdated or deprecated markers, workflow SHA pins, workflow permissions, and repository security controls that are observable from the working tree or the GitHub API.

Method: inspect `package.json` and `package-lock.json`; install with scripts disabled; read the lockfile and installed `package.json` files; cross-check license and integrity metadata against the npm registry (`npm view`); run `npm audit`; verify every Actions pin against the upstream tag via the GitHub API; read every workflow, Dependabot, and branch-ruleset configuration; then run the project tests and build. Settings that only a repository administrator can see are marked as unverified rather than repeated as fact.

This is not a legal opinion, a security certification, or a guarantee that no vulnerability exists. Audit results describe the advisory database at the time of the run.

## 2. Review metadata

- Audit date: 2026-12-14
- Reviewed commit: `486fc05d209eb65437cc2ed793b77dfff24a1f03` (`chore(deps-dev): bump @playwright/test from 1.65.1 to 1.65.2 (#63)`, 2026-12-12)
- Local toolchain: Node `v24.14.0`, npm `11.11.0` (Windows, x64)
- Project requirement: `engines.node >=22` in `package.json`; CI runs Node 22 (`actions/setup-node` with `node-version: '22'`)
- Lockfile: `lockfileVersion 3`, 5 packages total, all `dev: true`
- Issue: #22, branch `docs/issue-22-dependency-review`

## 3. Direct dependency inventory

`package.json` declares no `dependencies`, only two `devDependencies`. Both are already at the latest version reported by `npm outdated` on the audit date, except as noted in section 5.

| Package | Declared range | Resolved version | License (registry + installed `package.json`) | Used by | Shipped to users? |
|---|---|---|---|---|---|
| `@playwright/test` | `^1.65.2` | 1.65.2 | Apache-2.0 | `tests/browser/*.spec.js` (`test`, `expect`) | No |
| `@axe-core/playwright` | `^4.14.1` | 4.14.1 | MPL-2.0 | `tests/browser/site.spec.js` (`AxeBuilder`) | No |

Neither package is imported by `site/` (the built site), `scripts/build.mjs`, or `scripts/serve.mjs`. The build copies `site/` into `dist/` (`cp('site','dist',...)`) and logs "no runtime dependencies"; the built output contains no `node_modules`. Site code imports only relative modules (`./filters.js`, `./review-window.js`) and Node built-ins in scripts.

Implication: these packages run on contributor and CI machines during testing. A vulnerability in them does not run in the published static site, but it can still compromise a developer machine or a CI run, so it is reviewed with the same care as a runtime dependency.

## 4. Transitive dependency and license findings

The lockfile resolves exactly three transitive packages, for five packages total. Every entry carries a `resolved` registry URL and a full `sha512-...` integrity hash, and `npm ci --ignore-scripts` verified them on install. Registry `dist.integrity` values checked on 2026-12-14 match the lockfile hashes.

| Package | Version | License | Introduced by |
|---|---|---|---|
| `axe-core` | 4.14.1 | MPL-2.0 | `@axe-core/playwright` |
| `playwright` | 1.65.2 | Apache-2.0 | `@playwright/test` |
| `playwright-core` | 1.65.2 | Apache-2.0 | `@playwright/test` and `@axe-core/playwright` (deduplicated, pinned by `playwright`) |

Findings:

- Licenses actually present in the npm tree: Apache-2.0 (`@playwright/test`, `playwright`, `playwright-core`) and MPL-2.0 (`@axe-core/playwright`, `axe-core`). No GPL, AGPL, LGPL, or unlicensed package is present. Every installed package ships a `LICENSE` file whose text matches its `package.json` license field; no missing or ambiguous license metadata was found.
- `axe-core` also ships `LICENSE-3RD-PARTY.txt`, listing bundled components (for example colorjs.io, core-js-pure, css-selector-parser, doT.js) under the MIT License inside the single `axe.js` bundle. These are bundled source files, not separate lockfile packages, and MIT is on the project's allowlist (section 7), so no allowlist change is needed. They are test-only code and are not shipped.
- Playwright packages ship `ThirdPartyNotices.txt` and per-bundle `.LICENSE` sidecar files for inlined code. Licenses of bundled files should be re-checked if a Playwright upgrade changes the notice files.
- Browser binaries are outside the lockfile: `playwright-core` `browsers.json` pins Chromium revision 1255, and CI downloads it via `npx playwright install --with-deps chromium`. The downloaded build is determined by the pinned `playwright-core` version, but it is executable code fetched at CI time; treat a Playwright upgrade as a browser-binary change too.

## 5. npm audit results

Commands run on 2026-12-14 after `npm ci --ignore-scripts`:

```text
npm audit --json   -> 0 vulnerabilities at every severity (info/low/moderate/high/critical all 0); exit 0
npm audit          -> "found 0 vulnerabilities"
npm audit --audit-level=high   -> "found 0 vulnerabilities"; exit 0 (this is the CI gate)
npm outdated --json -> @playwright/test: current 1.65.2, wanted 1.66.0, latest 1.66.0
```

Findings:

- No known vulnerabilities were reported for the five locked packages on the audit date. `npm audit` reports only what the registry advisory database knows; it does not prove absence of vulnerabilities.
- One outdated package: `@playwright/test` 1.65.2 has a newer 1.66.0 available (within its `^1.65.2` range, so a lockfile-only update is possible). `@axe-core/playwright` is at latest. This requires a normal reviewed update (section 8), not an emergency fix, because audit is clean.
- `npm view <package> deprecated` returned empty for all five packages: none is marked deprecated. No package is flagged unmaintained in registry metadata checked for this review; Playwright and axe-core are actively released upstream.

## 6. GitHub Actions SHA-pin verification

Every `uses:` step in `.github/workflows/ci.yml` and `.github/workflows/dependency-review.yml` is pinned to a full 40-character commit SHA. This is also enforced by `tests/repository.test.js` ("workflow dependencies are immutable and PR code has no deployment permissions"), which fails if any pin is not a 40-hex SHA, and forbids `pull_request_target` and `secrets.` in workflows.

Each pin was verified on 2026-12-14 against the upstream repository tag (`GET /repos/{owner}/{repo}/git/ref/tags/{tag}`), and every annotated version comment matches the tag target:

| Action | Pinned SHA | Comment | Tag target verified |
|---|---|---|---|
| `actions/checkout` | `3d3c42e5aac5ba805825da76410c181273ba90b1` | `v7.0.1` | matches `v7.0.1` |
| `actions/setup-node` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | `v7.2.0` | matches `v7.2.0` |
| `actions/upload-pages-artifact` | `fc324d3547104276b827a68afc52ff2a11cc49c9` | `v5.0.0` | matches `v5.0.0` |
| `actions/deploy-pages` | `368f82528645a54fb793d4d04e342629a3f51346` | `v5.0.1` | matches `v5.0.1` |
| `actions/dependency-review-action` | `bbc44d14a204704ccc493733616cd1e93a0321ec` | "immutable upstream revision" | matches `v5.0.1` |

Minor finding: the `dependency-review-action` comment does not name `v5.0.1` even though the pin is exactly that tag. Updating the comment is cosmetic; the pin itself is correct.

All five upstream repositories are the official `actions/*` projects and were not archived at review time. No third-party (non-`actions`) actions are used. Dependabot's `github-actions` ecosystem (section 7) proposes pin updates as reviewed PRs; it cannot move a pin silently.

Permission and credential review:

- `ci.yml` sets top-level `permissions: contents: read`. Only the `deploy` job escalates, to `pages: write` and `id-token: write`, and that job runs only on non-PR events on `main` (`if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`, `needs: test`).
- Artifact upload is likewise gated to non-PR `main` runs. Pull-request code executes only in the read-only `test` job, with no secrets and no deploy step. There is no `pull_request_target` anywhere.
- Both `actions/checkout` steps set `persist-credentials: false`, so the checkout token is not left in the workspace for later steps (including PR-controlled test code) to read.
- Jobs have timeouts (15 min `test`, 10 min `deploy`, 5 min dependency review) and CI cancels superseded runs per ref.
- Residual risk to keep in mind: PR code still executes in CI (`npm test`, build, browser tests, and a Playwright browser download). The controls above limit it to a read-only, secretless, short-lived runner, but a first-time contributor workflow run may still need maintainer approval on the Actions page, as noted in `docs/operations.md`.

## 7. Existing security controls and limitations

Verified from files in this repository:

- Dependabot (`.github/dependabot.yml`): weekly updates for `npm` and `github-actions`, each capped at 3 open PRs. No auto-merge workflow exists, so updates merge only through reviewed PRs. There is no grouping configuration, so each package gets its own PR.
- Dependency review (`.github/workflows/dependency-review.yml`): runs on every pull request, `fail-on-severity: high`, allowlist `Apache-2.0, MIT, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, CC0-1.0, Python-2.0, MPL-2.0`. It reviews license and vulnerability changes introduced by the PR.
- `npm audit --audit-level=high` runs in CI before tests, after `npm ci --ignore-scripts`.
- Lockfile integrity: `package-lock.json` pins resolved URLs and `sha512` integrity for all 5 packages; `npm ci` fails if the installed tree does not match.
- Branch protection, verified via the GitHub API on 2026-12-14: ruleset "Protect main: reviewed, tested contributions" is active, blocks deletion and force-push, requires a pull request with 1 approving review, code-owner review, resolved review threads, stale-review dismissal, last-push approval, and the `test` status check. There are no bypass actors for the authenticated reviewer account used in this review.

Not independently verifiable without repository-admin access (the API returned 403 for this contributor account):

- Secret scanning and push protection, Dependabot vulnerability alerts and security updates, and private vulnerability reporting. `docs/operations.md` states these were active at repository creation; this review could neither confirm nor refute the live settings.
- Repository-level Actions permission defaults. The workflows set their own least-privilege permissions, which is the controlling layer here, but an admin can confirm no broader default overrides them.

Gaps and stale claims found:

- The branch ruleset requires only the `test` status check. The `dependency-review` job runs on PRs but is not a required check, so a PR could merge with a red dependency-review result if reviewers approve anyway. Smallest fix (admin action, no new workflow): add the `dependency-review` job context to the ruleset's required status checks.
- `SECURITY.md` links private vulnerability reporting at the pre-transfer path `gsel001/one-meal-forward`. The repository now lives at `onemealforward/omf`; open PR #64 ("Point project links at the transferred repository") addresses that link, so this review does not duplicate that change. Separately, `docs/operations.md` still gives the old Pages URL `gsel001.github.io/one-meal-forward`; PR #64 does not update `docs/operations.md`, so that URL remains a separate follow-up and is intentionally not fixed here.
- `npm audit` in CI fails only at `high` and above. A future moderate advisory in a test-only package would not block CI; reviewers should still check the full audit output on dependency PRs.

## 8. Repeatable dependency-update review checklist

For every Dependabot or manual dependency PR, a reviewer can reproduce this review in minutes:

1. Read the diff. Confirm only `package.json` ranges and `package-lock.json` changed, and note every added, removed, or version-bumped package, including transitive ones (`git diff -- package.json package-lock.json`, or `npm ls --all` before/after).
2. `npm ci --ignore-scripts` — must succeed cleanly, proving the lockfile installs as pinned.
3. `npm audit` and `npm audit --audit-level=high` — must report 0, or any finding must be triaged by severity and reachability before merge (section 9). Do not suppress a finding to get a green check.
4. Licenses: `npm ls --all` the tree, then check each package: `npm view <name>@<version> license` and the `LICENSE` file in `node_modules/<name>`. Confirm each license is on the allowlist in `dependency-review.yml` (Apache-2.0, MIT, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, CC0-1.0, Python-2.0, MPL-2.0) or get maintainer agreement first. Watch for new bundled-code notices (`LICENSE-3RD-PARTY.txt`, `ThirdPartyNotices.txt`) on Playwright/axe upgrades.
5. Release notes and scripts: read the upstream changelog for the new version; check for new install/postinstall scripts (`npm view <name>@<version> scripts`) — CI installs with `--ignore-scripts`, so new lifecycle scripts are a red flag to discuss, not a silent pass.
6. Outdated/deprecated: run `npm outdated` and `npm view <name> deprecated`; note anything deprecated or unmaintained.
7. Run `npm test`, `npm run build`, and `npm run test:browser` (after `npx playwright install chromium` locally).
8. For Actions updates: confirm each new pin is a full 40-character SHA, dereference it with `gh api repos/{owner}/{repo}/git/ref/tags/{tag}` and confirm the tag target equals the pin, and confirm permissions and `persist-credentials: false` are unchanged.
9. Never auto-merge. A second person approves, per the branch ruleset.

To re-run the full review behind this document:

```bash
node --version
npm --version
git rev-parse HEAD
npm ci --ignore-scripts
npm audit --json
npm outdated --json
npm ls --all
npm test
npm run build
npm run test:browser
```

## 9. Vulnerability reporting and remediation

Reporting: follow `SECURITY.md`. Use GitHub private vulnerability reporting; never publish exploitable details, affected-version exploits, or credentials in a public issue or PR. Include affected files, reproduction with synthetic data, impact, and suggested mitigations. Never test against third-party organizations or real beneficiaries.

Remediation procedure when an audit or Dependabot alert identifies a vulnerability:

1. Identify severity, affected package, and the dependency path (`npm audit` JSON gives `via` paths; `npm ls <name>` shows who depends on it).
2. Assess reachability. For this project all npm packages are development-only: exposure is contributor and CI machines that run tests, plus the CI-downloaded Playwright browser binaries. The published static site does not execute them. State this explicitly in the private report; do not dismiss a finding solely because it is dev-only.
3. Fix by the smallest reviewed change: bump the affected package (directly, or the parent that pulls it in), regenerate `package-lock.json`, and re-run section 8. Prefer a patched release over an `overrides` pin; if an override is unavoidable, document why and when it can be removed.
4. If no fix exists upstream, consider removing the dependency, pinning to a safe range, or accepting the risk in writing with a maintainer decision recorded privately; coordinate disclosure timing with the reporter.
5. Verify: clean `npm ci --ignore-scripts`, clean `npm audit`, `npm test`, `npm run build`, `npm run test:browser`, and the existing workflow checks. Update this document's audit date and findings when the tree changes materially.

## 10. References

- npm audit documentation: https://docs.npmjs.com/cli/v10/commands/npm-audit
- npm package-lock integrity and `npm ci`: https://docs.npmjs.com/cli/v10/commands/npm-ci
- GitHub dependency review: https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-dependency-review
- GitHub: pinning actions to a full-length commit SHA: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions#using-third-party-actions
- GitHub Dependabot configuration: https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuration-options-for-the-dependabot.yml-file
- GitHub private vulnerability reporting: https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability
- Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
- Mozilla Public License 2.0: https://www.mozilla.org/en-US/MPL/2.0/
- Registry metadata for `@playwright/test`, `playwright`, `playwright-core`, `@axe-core/playwright`, and `axe-core` (versions, licenses, integrity hashes) via `npm view`, checked 2026-12-14.
- Upstream Actions tags via the GitHub REST API (`git/ref/tags/*`), checked 2026-12-14.

See also the [operations guide](operations.md), which covers hosting, branch protections, and weekly upkeep, and [SECURITY.md](../SECURITY.md) for reporting.
