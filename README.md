# Beacon · Incident desk

When an API slows down, the next person on call needs to know what changed and whether the fix held. Beacon is a MERN incident tracker that keeps each incident, its severity and its timestamped handoff notes together.

## Technology and architecture

- **Frontend:** React with Vite.
- **Backend:** Node.js and Express.js serve the built frontend and JSON API from one server.
- **Database:** MongoDB, accessed through the official MongoDB Node.js driver.
- **Shared workflow rules:** `shared.js` supplies the service, priority and stage values to both client and server.
- **Tests:** Node.js test runner with HTTP integration tests and an isolated MongoDB process.

The browser calls the Express API for incident reads and writes. Each MongoDB incident document embeds its short, timestamped transition history; a conditional update protects simultaneous stage changes.

- Report an incident with a title, affected service and severity.
- Search by title and filter by service or stage. The stage counts update with your filters.
- Move an incident from **Investigating** to **Monitoring** to **Resolved**. Each transition requires a note.
- Reopen the timeline to see the full handoff. If two people submit the same transition, only the first update is saved.

![Beacon incident dashboard showing five sample incidents](desk.png)

## Quick demo

Use Node.js 20.20 or 22.12+ and npm. The demo does not require a separate MongoDB installation.

```sh
git clone https://github.com/bhaveshsaini-hub/beacon-incident-desk.git
cd beacon-incident-desk
npm ci
npm run demo
```

Open [Beacon locally](http://127.0.0.1:3000) after the server prints the URL. The first demo or test run downloads MongoDB 7.0.24 and needs internet access. On Windows the download is about 600 MB. The demo launches a temporary MongoDB process, ignores `MONGODB_URI`, and starts with five examples. Stopping the process discards demo changes.

1. Choose **New incident**, enter “Delayed exports”, select Workers and Major, then create it.
2. Open the new row. Enter “Restarted the queue consumer” and move to Monitoring.
3. Reopen it, enter “Backlog cleared and delivery times recovered” and move to Resolved.
4. Reload, choose Resolved, filter by Workers and search for “exports”. Open the result to see the full timeline.

## Persistent use

After `npm ci`, start MongoDB locally or set `MONGODB_URI` in your shell to a connection string including a database name. The default is `mongodb://127.0.0.1:27017/beacon`. Never commit credentials. `PORT` defaults to `3000`.

```sh
npm run build
npm start
```

Rebuild after changing the frontend. Express serves the Vite production build and JSON API on the same loopback address. Persistent mode starts with an empty collection on first use.

## How it works

- [React](src/main.jsx) manages search, service filters and the incident dialog. **Refresh** fetches other users’ changes. Vite builds the frontend.
- [Shared constants](shared.js) define allowed services, severity levels and workflow stages for both layers.
- [Express on Node.js](server/app.js) validates every write. The [server entry point](server/index.js) connects the official MongoDB driver and creates a descending index on `updatedAt`.
- Each document embeds its own history. With three stages and no reopening, the array holds at most three entries. A single conditional write changes the stage and appends a note together. Two tabs advancing the same stage cannot overwrite each other.

| Method and route | Successful result |
| --- | --- |
| GET /api/incidents | 200, newest updates first |
| POST /api/incidents | 201, title (4–100 trimmed characters), service and priority. Starts in Investigating |
| PATCH /api/incidents/:id | 200, next status and a required note of up to 300 trimmed characters |

Invalid input returns 400, missing incidents 404, skipped or stale transitions 409, oversized bodies 413 and unexpected server failures 500. For a conflict, close the dialog, refresh and read the latest note before retrying.

## Verification and limits

Run `npm test` for HTTP integration tests using Node’s test runner and an isolated MongoDB process. The tests never connect to the configured persistent database. They check malformed JSON, the 8 KB body limit, trimmed title length, server-controlled history, invalid IDs and missing records. The concurrency test sends two distinct notes and compares the winning request with the note stored in MongoDB.

### Reproduce a conflicting update

1. Run the demo and open the same Investigating incident in two browser tabs.
2. Enter a different note in each tab. Move the first tab to Monitoring, then try the same action in the second tab.
3. The second tab should show a conflict and keep the draft visible. Copy the draft before closing the dialog if you need it.
4. Close the dialog, choose **Refresh** and reopen the incident. The timeline should contain exactly two entries, with only the first tab’s note under Monitoring.

### Limitations

Designed for local evaluation. There is no authentication or tenant isolation. Keep the server private. Filtering runs in memory over the full list, updates require refresh, and resolved incidents are read-only. A larger deployment would need access control, pagination and a reopening policy.

## AI development experience

I used the signed-in [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) to review the source and tests named in this [review brief](CODE0-REVIEW.md). Code0 produced the findings in [CODE0-RESULTS.md](CODE0-RESULTS.md). It did not run automated tests or browser checks; the report separates source findings from recommended verifications. I independently checked the referenced routes, React functions and test assertions. Codex also assisted with implementation and test automation during development.

### Code0 activities and independent checks

1. **Incident creation and validation.** Code0 traced the React dialog through `POST /api/incidents`, including whitespace, invalid types and client-supplied status/history. It found that the server trims and validates input, ignores client-supplied workflow fields and creates the initial Investigating entry. I independently checked `Editor.submit`, the API route and the matching creation assertions in `tests/api.test.js`. The report recommends a focused API check; Code0 did not run it.

2. **Concurrent stage changes and timeline.** Code0 inspected simultaneous Monitoring requests, skipped stages, missing IDs and the resolution timeline. It found a conditional MongoDB update that changes the stage and appends the note atomically, so the competing request receives a conflict. I independently checked the route and concurrency assertions in `tests/api.test.js`, which expect one 200, one 409 and only the winning note. Code0 did not execute those tests.

3. **Search, service filters and failed saves.** Code0 traced saving an API incident while Workers is selected and reviewed error/conflict behavior. It found that a successful save resets the filters and shows the new row, while a failed request leaves the dialog and draft open. I independently checked the React filtering, save and error paths. Code0 recommended browser scenarios for save failures and stale conflicts but did not run browser checks.

Earlier project verification included the API test suite, MongoDB record inspection and an Edge browser check of filter reset and draft retention. Those checks were performed independently of Code0. The report includes the source locations, observed behavior, gaps and reproducible follow-up checks.
