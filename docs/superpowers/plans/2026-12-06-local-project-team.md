# Local Project Team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan.

**Goal:** Run an entirely browser-local project from Work and Documents through Production handoff, without assigning sample people.

**Architecture:** Add optional roster data to existing account-scoped IndexedDB project records. Work → Project members appends local people atomically. The shared board repository supplies that roster to task assignment, package ownership and quality review. Existing sample members and data stay unchanged.

**Tech Stack:** React, Zod, IndexedDB, Playwright.

**Spec:** [ADR-008](../../decisions/008-browser-local-project-catalog.md), [ADR-006](../../decisions/006-production-processing-quality.md).

- [x] Prove the owner/reviewer gap through a clean custom project test.
- [x] Add local roster persistence and a Work team editor. Do not implement invitations, sign-in mapping, server authorization, role permissions or deletion in this slice.
- [x] Verify persistence and cross-tab visibility, isolation and the complete custom project lifecycle through handoff. Run frontend tests and the demo build.
