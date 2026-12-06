# Local Project Editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan.

**Goal:** Let users edit their saved project name and description without a backend.

**Architecture:** Reuse the existing project form and account-scoped IndexedDB catalog. Compare the editor snapshot and commit new metadata in one read/write transaction; reuse cross-tab catalog notifications.

**Tech Stack:** React, Zod, IndexedDB, Playwright.

**Spec:** [ADR-008](../../decisions/008-browser-local-project-catalog.md). Keep the existing worktree based on main; no backend or storage migration is in scope.

- [x] Add an end-to-end case for editing, reload, stable task link, sample-project restriction and concurrent stale editor rejection.
- [x] Implement `updateLocalProject(scope, expected, metadata)` and edit mode in the existing Work → Projects form. Keep the same record ID, project ID, workspace, and project key.
- [x] Format, lint and typecheck. Run frontend unit tests, the browser smoke suite and the production demo build.
