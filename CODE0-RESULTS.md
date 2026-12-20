# Beacon review results

## Provenance

I attempted to run the three requested reviews in the signed-in Code0 VS Code extension. Code0 could not start its Codex provider and returned: `failed to prepare Windows sandbox: app runtime provisioning service is unavailable; refusing helper fallback`. The extension did not inspect the source or produce this report. The findings below are an independent source review of the files named in [CODE0-REVIEW.md](CODE0-REVIEW.md). Verification recommendations are labeled separately from evidence already present in the repository.

## 1. Incident creation and server-owned fields

**Reviewed:** `Editor.submit` and `request` in `src/main.jsx`, `POST /api/incidents` in `server/app.js`, and the creation assertions in `tests/api.test.js`.

**Observed behavior:** The React dialog sends its `FormData` as JSON. The API accepts only a string title, trims it, requires 4–100 characters after trimming, and checks service and priority against the shared allowlists. It constructs the initial `Investigating` status and history itself; extra client fields such as `status` and `history` are ignored. The JSON parser caps request bodies at 8 KB. Whitespace-only titles and short trimmed titles return 400, and invalid JSON and oversized bodies return 400 and 413 respectively.

**Gap or assessment:** The browser's `required` and `minLength` checks do not reject whitespace-only input because the raw input can meet the browser length constraint. The server catches it and the dialog displays the API error while retaining the form. Server-side validation remains authoritative for direct API calls.

**Existing verification evidence:** `tests/api.test.js` includes invalid type, blank/short/long title, invalid service/priority, forged status/history, malformed JSON and oversized body assertions. The test suite was run earlier during this assessment; it was not rerun while preparing this report.

**Recommended check:** POST a padded valid title together with a forged `Resolved` status and history. Expect 201, the trimmed title, `Investigating`, and exactly one server-created history entry. POST a whitespace-only title and a numeric title; expect 400 and no inserted record for either.

## 2. Concurrent transitions and timeline

**Reviewed:** `PATCH /api/incidents/:id` in `server/app.js` and the lifecycle/concurrency assertions in `tests/api.test.js`.

**Observed behavior:** The route validates the ObjectId, requires a non-empty note of at most 300 trimmed characters, and accepts only a next stage. Its single `findOneAndUpdate` matches both `_id` and the immediately preceding status while changing status and appending the note. Concurrent attempts to move the same incident to Monitoring therefore cannot both match. If the record exists after a failed conditional update, the API returns 409; a valid but absent ID returns 404; an invalid ID returns 400. A skipped stage returns 409. Resolution appends the third and final entry after Investigating and Monitoring.

**Gap or assessment:** The update and note append are atomic for a given transition. Resolved incidents have no next stage and the UI renders them read-only. Reopening is outside the current workflow.

**Existing verification evidence:** `tests/api.test.js` submits two simultaneous Monitoring requests with different notes and asserts one 200, one 409, and only the winning note in MongoDB. It also checks invalid and missing IDs, skipped resolution, and a three-entry timeline after resolution. The test suite was run earlier during this assessment; it was not rerun while preparing this report.

**Recommended check:** Starting from Investigating, send two PATCH requests for Monitoring concurrently with different notes. Expect one 200 and one 409, with only the successful note stored. Then resolve the incident and expect the timeline order to be Investigating, Monitoring, Resolved, with three entries.

## 3. Search, service filters, saves and drafts

**Reviewed:** `App.matches`, `App.filtered`, `App.saved`, `Editor.submit` and `request` in `src/main.jsx`, plus the API behavior in `server/app.js`.

**Observed behavior:** Search matches trimmed, case-insensitive title text; the service filter is applied alongside it, and stage filtering is applied to those matches. After a successful save, `saved` inserts or replaces the saved row, closes the dialog, resets the stage to All, clears the search and resets the service filter to All services. A newly created API incident therefore remains visible when the user had Workers selected. On a failed request, the dialog shows an alert, clears its busy state and stays open; the save callback does not run, so the list and filters are not reset. A conflict likewise leaves the note draft in the open dialog until it is closed.

**Gap or assessment:** The displayed incident timeline can be stale after a conflict. The README's recovery path to close the dialog, refresh and reopen the incident is appropriate. There is no automatic refresh across tabs.

**Existing verification evidence:** The project README records a browser check where an invalid title kept the dialog draft and filters, while a successful API incident save cleared Workers, stage and search filters and showed the new row. This report's review was source-based; I did not repeat that browser check here.

**Recommended check:** Select Workers and a stage, enter a search term, then create an API incident. Expect the new API row to appear and all three filters to reset. Next force a failed request in a separate local test run; expect an alert, an open dialog with its draft intact, and no filter reset. For a stale transition, expect 409, a retained note draft, and the updated timeline after refresh.
