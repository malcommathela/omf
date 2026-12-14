# Operating OneMealForward

## Hosting

GitHub Pages serves the `dist` artifact. The `Quality and Pages` workflow tests and builds on pushes to main and pull requests. Only the main-branch push/manual run can upload and deploy; PR code has read-only permissions, no secrets, no persisted checkout credentials, and no deployment job. Do not use `pull_request_target` to execute contributor code. Workflow pins are full upstream commit SHAs. No custom domain, account signup, backend, paid runners, or cloud services are needed.

Use the repository's Actions page to inspect the `test` job and deployment. A successful main run publishes to https://gsel001.github.io/one-meal-forward/. Recover a failed deployment by fixing the cause through a reviewed PR and rerunning the workflow; never skip tests to publish. To roll back, propose a new revert commit through review; do not rewrite published history.

## Repository protections

The launch configuration targets a main-branch ruleset requiring a pull request, one approving review, code owner review, resolved review conversations, and the `test` status check. It blocks deletion and force pushes and has no bypass actors. The bootstrap commit necessarily precedes this ruleset. Confirm the live settings at Settings → Rules → Rulesets; the launch handoff reports whether GitHub accepted them.

**Independent review:** authors cannot approve their own PRs. Either partner may merge a routine contribution only after eligible independent non-author human approval, passing required checks and resolution of required review threads, subject to the [founding partnership](governance/FOUNDING_PARTNERSHIP.md). Jointly authored code, security or branch-rule changes need a qualified independent human reviewer; defer if none is available. See the [governance roster](governance/ROSTER.md) for current roles and verified access. Additional access requires mutual agreement, consent and least privilege. GitHub Actions may require an authorized repository maintainer to approve a first-time external contributor's workflow run; review the code first.

Secret scanning and push protection were already active at repository creation and are preserved. Dependabot vulnerability alerts, security updates, and private vulnerability reporting are enabled. GitHub-hosted static Pages cannot set arbitrary security headers; a restrictive meta CSP protects resource loading, but HTTP-only defenses such as CSP frame-ancestors are unavailable here. Do not claim a full security audit or certified WCAG compliance.

## Weekly upkeep (about 15 minutes, plus review work)

1. Triage issues and Discussions; remove sensitive information and scams promptly. There is no guaranteed moderation response time.
2. Check mission evidence links and source issue states. Close/remove stale tasks and suspend disputed organization requests. Renew only after a real review, within 90 days. The site evaluates expiry on load and does not fetch issue status live.
3. Review Dependabot PRs. Check release notes, new scripts, licenses, lockfile diffs, audit results, and immutable Actions pins. Never auto-merge without review. No deployed runtime dependencies exist; development packages include Playwright and axe-core, currently Apache-2.0/MPL-2.0 licensed respectively. Transitive license changes need review too.
4. Update the impact ledger only for accepted, unique, evidence-linked community work. Initial setup is excluded.
5. Check the latest deployment and respond to newcomer questions when available.

Quarterly, recheck funding links, moderation capacity, accessibility feedback, and license policy. If moderation cannot be sustained, stop accepting new organization listings until it can.

## Local verification

Run `npm ci --ignore-scripts`, `npm audit --audit-level=high`, `npm test`, `npm run build`, and `npm run test:browser` after installing Chromium with Playwright. CI performs those checks using Node 22. Functional and axe tests run in Chromium at desktop and mobile dimensions; this is not testing on physical iOS/Android devices or every browser. A human should perform screen-reader, zoom, translation, and safeguarding reviews before expanding the service.

The dependency-review workflow reviews new dependency vulnerabilities and allowed licenses on PRs. Mozilla Public License 2.0 is accepted for the development-only axe-core package; do not relicense upstream code. No upstream library is shipped in the website. License allowances are not a legal opinion. The dated inventory, audit results, Actions pin verification, and update checklist live in [the dependency review](dependency-review.md); refresh that document when the dependency tree changes materially.

## First partner checklist

Follow verification.md; do not invite or message organizations on another person's or the project's behalf without appropriate authorization. Material external commitments require both Co-Owners' written agreement; routine outreach may be delegated by mutual agreement. A listing needs official public evidence, consent, reviewer, scope, safe contact route, and expiry. No field outcomes are assumed. Funding accounts, applications, purchases, and claims of charitable status remain unapproved.


## One-time setup safety and recovery

The launch helper (scripts/configure-github.py) is **not a maintenance
or synchronization tool**. Running it without arguments performs a local
no-op and makes no network calls. It requires an explicit --apply switch
and verifies the authenticated GitHub owner for first-time initialization.
It creates only issue scaffolding and an empty mission catalogue; genuine tasks
require a reviewed PR and must not inherit invented verification dates.
If any issue or pull request already exists (open or closed), it stops before
making changes. It never matches or adopts public issues by title, even when
the reported author is the owner. Existing issue content is not review evidence.
An interrupted setup must be inspected manually rather than rerun as maintenance.
If site/data/missions.json already exists, it refuses to alter GitHub or
rewrite the data file. It also uses an exclusive-create operation to
prevent accidental overwrite. Never delete live mission records to rerun it.

For disaster recovery, restore code and records from reviewed Git history
or a verified independent export; do not rerun bootstrap to regenerate
the active catalogue. Rebuild locally with npm ci --ignore-scripts,
npm test, and npm run build, and publish only through the protected main
branch after review. Reconfirm partner permissions and expiry dates before
republishing any recovered organization listing. A backup of repository code
is not a backup of deleted external GitHub discussions or issues.

The bootstrap safety behavior is checked in CI using Python's standard
library (tests/test_bootstrap.py); no pip packages are installed.
