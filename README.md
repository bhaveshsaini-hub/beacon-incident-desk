# Beacon · Incident desk

When an API slows down, the next person on call needs to know what changed and whether the fix held. Beacon is a MERN incident tracker that keeps each incident, its severity and its timestamped handoff notes together.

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

I asked the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) to review three workflows using this [review brief](CODE0-REVIEW.md). Codex assisted with implementation and test automation. The outcomes below come from running the [API tests](tests/api.test.js), inspecting MongoDB records and exercising the UI in Edge.

### 1. Which fields can a client set when reporting an incident?

**Code0 review request.** Trace the React form through `POST /api/incidents` and check whether a direct API call could bypass validation or supply its own history.

**Independent check and outcome.** Blank, non-string and out-of-range titles returned 400 without inserting records. A valid request that included a fabricated Resolved status and note returned 201 with a trimmed title and one Investigating entry. The server constructs the initial history itself.

### 2. Can two operators accidentally append duplicate notes?

**Code0 review request.** Examine the MongoDB update filter and distinguish a stale request from a skipped stage or a missing record.

**Independent check and outcome.** Two simultaneous Monitoring requests used different notes. One returned 200 and the other 409. Reading MongoDB immediately after the race confirmed that only the accepted note was stored. Resolution brought the history to three entries. A skipped stage returned 409 and a valid ID for a missing incident returned 404.

### 3. What happens to filters and drafts after a save?

**Code0 review request.** Trace the React save and error paths when the current filters would hide a new incident.

**Independent check and outcome.** The Edge browser test selected Workers and Investigating, searched for `invoice` and submitted a whitespace-only title. The error left the draft and filters intact. Creating an API incident named “Delayed exports” cleared all three filters and showed the new row. In the [two-tab check](#reproduce-a-conflicting-update), the stale tab retained its unsent draft until the dialog closed.
