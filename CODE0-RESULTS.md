# Beacon review results

## Checks performed

I read `CODE0-REVIEW.md` and inspected `server/app.js`, `src/main.jsx`, `shared.js`, and `tests/api.test.js` in the local checkout. After writing this report, `git status --short --branch` showed only `CODE0-RESULTS.md` modified, and a scoped `git diff` showed changes only to this report. I did not run the automated tests or a browser check; the verifications below are recommendations, not results from this review.

## 1. Incident creation and server-owned fields

**Relevant code:** `Editor.submit` and `request` in `src/main.jsx`; `POST /api/incidents` in `server/app.js`; the allowlists in `shared.js`; creation cases in `tests/api.test.js`.

**Observed behavior:** The creation dialog turns its `FormData` into JSON and posts it to `/api/incidents`. Its title input has native `required`, `minLength=4`, and `maxLength=100` constraints. The server independently requires a string title with 4–100 characters after trimming, and requires `service` and `priority` to be members of the shared allowlists. It constructs a new document using only those validated fields, sets status to the first stage (`Investigating`), creates one initial history entry, inserts the document with MongoDB, and returns 201. Client-supplied `status` and `history` are ignored. The JSON parser is limited to 8 KB; malformed JSON maps to 400 and oversized JSON to 413.

**Gap:** The browser's length check counts whitespace, so a whitespace-only title can pass the dialog's native check and reach the server. The server rejects it and the dialog displays the error while retaining the form. This is a client-side validation gap, not a path to storing an invalid title. The API tests cover blank, short, long, and numeric titles, invalid service/priority, malformed/oversized requests, and forged status/history; they do not test the dialog itself.

**Recommended verification (not run):** Run `node --test tests/api.test.js`. Expect the lifecycle test to pass; specifically, the creation assertions should show that a padded title is stored trimmed with `Investigating` and exactly one initial history entry despite a forged `Resolved` status/history, while invalid input leaves the collection empty.

## 2. Concurrent transitions and timeline

**Relevant code:** `PATCH /api/incidents/:id` in `server/app.js`; the concurrent transition and timeline assertions in `tests/api.test.js`.

**Observed behavior:** The route accepts only a valid ObjectId and a requested stage after the first stage, and requires a trimmed non-empty note of at most 300 characters. It performs one `findOneAndUpdate` whose filter includes both the incident ID and the immediately preceding stage; the same atomic update changes status and appends the note. Two concurrent `Investigating` → `Monitoring` requests therefore cannot both match: one can return 200 and the other returns 409 after the route finds the incident still exists. Invalid IDs return 400, valid missing IDs return 404, and skipped stages return 409. Resolution appends a third history entry after the initial `Investigating` entry and the winning `Monitoring` note. In the UI, a resolved item has no next stage, so its editor has no transition form.

**Gap:** I found no transition-order or duplicate-note gap in the inspected route. The API test checks the contention outcome and that only the winning note was appended. The UI does not offer a reopen action; reopening is outside this three-stage forward workflow.

**Recommended verification (not run):** Run `node --test tests/api.test.js`. Expect the two simultaneous `Monitoring` requests to produce statuses 200 and 409, the stored timeline after the race to contain only the winning note, and the subsequent resolution to leave three entries in `Investigating`, `Monitoring`, `Resolved` order.

## 3. Search, service filters, saves, failures, and conflicts

**Relevant code:** `App`'s `matches`/`filtered` calculations and `saved` callback, plus `Editor.submit` and `request`, in `src/main.jsx`; the API outcomes in `server/app.js`.

**Observed behavior:** Search is a trimmed, case-insensitive substring match on title. The selected service is combined with search, and the stage tab filters those matches. A successful save prepends or replaces the returned row, closes the dialog, and resets stage, search, and service to their All/empty defaults, so an API incident created while Workers is selected becomes visible. A rejected HTTP response or fetch/parse failure is caught by `Editor.submit`: it shows an alert and clears the busy state without invoking `saved`, so the dialog and draft remain and the list/filter state is not reset. A stale transition returns 409; the dialog retains the typed note but continues to show the old incident timeline until the user refreshes and reopens it. There is no automatic cross-tab refresh.

**Gap:** The inspected `tests/api.test.js` is an API/MongoDB test and does not exercise search/filter reset or the dialog's failure/conflict behavior. Conflicts require a refresh to show the current timeline; this is a manual recovery path in the UI.

**Recommended browser verification (not run):** With the board loaded, select Workers, choose Monitoring, and enter a search term that matches no rows. Create an API incident titled `API smoke check`. Expect a successful save to close the dialog, clear the search, and reset service/stage filters so the new row is visible. Then start another create, enter a draft title, switch the browser's Network panel to Offline, and submit: expect an alert, an open dialog with the title intact, and unchanged filters; restore the network and retry to verify a successful save resets the filters. Finally, open the same Investigating incident in two tabs, submit a Monitoring note in the first, then submit a different note from the stale editor in the second. Expect 409, the second dialog and note draft to remain, and the old timeline to remain until refresh; after refresh/reopen, expect the Monitoring entry from the first tab.
