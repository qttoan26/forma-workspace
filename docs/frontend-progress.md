# Frontend progress

The fixed frontend master backlog remains **70 tasks**.

## Verified progress

- Completed: **70 / 70**
- Remaining: **0 / 70**
- Completion: **100%**

This count follows the previously agreed fixed backlog. Backend work is not counted as frontend progress.

## Completed frontend work

### Task 69 — Forma UI consolidation

Completed and validated:

- preserved the approved dashboard → project board → task experience
- formalized semantic Forma UI tokens without redesigning the approved visual direction
- reduced page-specific style drift across shared, dashboard and project-board surfaces
- kept pages-first architecture with shared styling only where it is earned
- CI passed typecheck, lint, formatting, tests and production build
- performance baseline and browser performance workflows passed

### Task 70 — Production frontend hardening

[PR #147](https://github.com/qttoan26/forma-workspace/pull/147) landed on `main` as `dcfec4f`. CI passed 245 web tests, 39 API tests, 57 Chromium smoke tests, typecheck, lint, formatting, production build, and both performance workflows. Coverage includes loading, unexpected-error and persistence-error regressions.

After merge, the [GitHub Pages deployment](https://qttoan26.github.io/forma-workspace/) served the verified build under `/forma-workspace/`. The deployed dashboard loaded, a direct task link opened the editor again after reload, a missing project rendered its own fallback and returned to the dashboard, and the skip link moved keyboard focus into the missing-project content without changing the route.

## Next phase

### Frontend extension — Projects

Work → Projects now supports browser-local project creation and discovery,
URL-backed search, live per-project task summaries and all existing project
views. Work sections and project pages can switch projects without carrying
another project's task state. Home links to saved projects. Catalog records are
scoped by account, workspace and deployment; duplicate keys are checked in one
IndexedDB transaction. See [the scope and remaining integration work](decisions/008-browser-local-project-catalog.md).

This extension does not change the fixed **70/70** frontend foundation count.
Documents and Production now share Work's URL-backed project selection and
account-scoped catalog lookup. Module navigation keeps the selected project;
project/account changes discard editors and drafts. Production reloads source
tasks and documents under that same scope before mutations.
Work → Projects also supports browser-local name and description changes without
changing task IDs, route links, or stored module data. The form rejects stale
updates from a second tab rather than overwriting a newer edit.

Custom projects can add browser-local team members for Work assignment and
Production ownership and QC. The local project flow supports recording handoff
without a connected API. Local members do not receive accounts or permissions.

Server project discovery, project membership and cross-device catalog sync need
an authoritative API.

Continue with the existing NestJS and MongoDB API. [PR #96](https://github.com/qttoan26/forma-workspace/pull/96) replaced PostgreSQL task persistence. Server-owned organization membership lookup and scoped delivery-access administration are implemented. The API now also provides separately authorized, revisioned customer-request/vendor-assignment organization bindings; see [the relationship contract](decisions/007-external-delivery-milestones.md#customer-request-and-vendor-assignment-relationships).

Next: server-owned Production package transitions and explicitly authorized share publication/revocation, followed by the four-field external milestone projection. Customers/Vendors milestone sections remain in implementation until those dependencies exist. These backend increments do not change the fixed frontend backlog count.

## Frontend-first release gate

Before moving on to backend integration, verify a newly created project in the
browser: add local members, assign a Work task, register a Document reference,
and take a Production package from intake through quality review and handoff.
Check the saved project and handoff after reload, and confirm another project
does not inherit the roster or package. Verify the Pages build and mobile
navigation without a production database. Release the frontend separately.

When the local frontend release is ready, continue with authoritative project
and member identities, server-verified Work/Document sources, and authenticated
Production sharing. Wire internal and partner screens only against verified API
contracts. Do not silently import demo data or treat local role labels as access
grants. Existing connected-only features remain explicitly unavailable in demo
mode.

### Browser-local usability follow-up

- Documents distinguishes a project with no references from a search with no
  results, with a project-scoped intake link or a filter reset.
- Production distinguishes an empty stage from filtered-out packages, with
  a project-scoped link to the relevant step or a filter reset.
- Inbox tracks pending IndexedDB replies per task when moving between
  conversations, so reopening a conversation cannot submit the same reply
  while its first write is still pending.

These refinements use the existing browser stores. They do not add an upload
service, run workflows automatically, or connect the demo to the API.

### Browser-local administration and workflow drafts

Admin → Teams reads the selected project's browser-local roster and links to
the same Work project for roster changes. Project roles remain assignment
labels, not invitations, account membership, or access grants. Automation's
draft preview hides outdated steps after an edit. The browser-only demo does
not execute workflows or administer shared organizations.
