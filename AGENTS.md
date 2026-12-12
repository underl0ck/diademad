# Diademad Project Instructions (`AGENTS.md`)

## 1. Core Philosophy
This is a financial valuation platform. Rigor, auditability, and data integrity are non-negotiable. We prefer deterministic, testable code over "magic". The goal is to be a "white box" valuation engine.

## 2. Build & Verification Commands
Before any change is considered complete, the following commands MUST pass:
- Build: `pnpm build`
- Test: `pnpm test`

If a test fails, STOP. Do not attempt to fix the test by weakening its assertions. Diagnose the root cause of the failure.

## 3. Architectural Boundaries
- **Data Sources:** The `src/lib/valuation/sources/` directory is the single source of truth for external data adapters (brapi, Yahoo, FMP). Do not duplicate fetch or mapping logic elsewhere.
- **Core Math:** The files in `src/lib/valuation/models/` and `src/lib/valuation/consensus.ts` define the core valuation logic. Do not alter them unless the task explicitly requires a change to the financial model itself.
- **Data Contract:** The `Fundamentals` interface in `src/lib/valuation/types.ts` is the immutable contract between data sources and the valuation engine.

## 4. Prohibited Practices
- **NO FAKE DATA:** Never use mock data in the production worker (`worker/`). If a real data source is unavailable, return a clean HTTP error (e.g., 404/400) and handle it gracefully in the UI.
- **NO SILENT FAILURES:** If a data source returns a critical field as `NaN` or `undefined`, the adapter must throw a clear error or return `null`. Do not default to `0`, as this corrupts the valuation.
- **NO SCOPE CREEP:** Do not refactor unrelated files. If a task requires a change in a file that is outside the stated scope, stop and ask for clarification.

## 5. Workflow for New Tasks
When given a new task (e.g., "Add a Yahoo Finance adapter"):
1.  **Plan:** Read the relevant files and output a plan. List the files you will create or modify and the steps to verify success.
2.  **Execute:** Write the code.
3.  **Verify:** Run `pnpm build && pnpm test`.
4.  **Iterate:** If the verification fails, diagnose the error and fix it. Do not proceed until it is green.
5.  **Report:** Summarize the changes made, the files affected, and the final test results.
