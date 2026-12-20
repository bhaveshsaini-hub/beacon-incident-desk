# Beacon · Incident desk

When an API slows down, the next person on call needs to know what changed and whether the fix held. Beacon keeps each incident, its severity and its timestamped handoff notes together.

![Beacon incident dashboard showing five sample incidents](desk.png)

## Quick demo

Use Node.js 20.20 or 22.12+ and npm. From the repository root run:

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:3000 after the server prints the URL. The first demo or test run downloads a MongoDB binary and needs internet access. The demo launches a real temporary MongoDB process, ignores MONGODB_URI, and starts with five examples. Stopping the process discards demo changes.

1. Choose **New incident**, enter “Delayed exports”, select Workers and Major, then create it.
2. Open the new row. Enter “Restarted the queue consumer” and move to Monitoring.
3. Reopen it, enter “Backlog cleared and delivery times recovered” and move to Resolved.
4. Reload, choose Resolved, filter by Workers and search for “exports”. Open the result to see the full timeline.

## Persistent use

Start MongoDB locally or set MONGODB_URI to a connection string including a database name. The default is mongodb://127.0.0.1:27017/beacon. Set the variable in your shell. Never commit credentials. PORT defaults to 3000.

```sh
npm run build
npm start
```

Rebuild after changing the frontend. Express serves the Vite production build and JSON API on the same loopback address. Persistent mode starts with an empty collection on first use.

## How it works

- React in src/main.jsx owns search, service filters and the incident dialog. Tab counts reflect the current search and service. Refresh fetches other users’ changes.
- shared.js defines allowed services, severity levels and workflow stages for both layers.
- Node.js and Express in server/app.js validate every write. server/index.js connects the official MongoDB driver and creates a descending updatedAt index.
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

## AI development record

Codex helped implement the incident workflow and prepare the following checks. Code0 was installed in VS Code, but no Code0 review was completed.

| Development task | Verification | Outcome |
| --- | --- | --- |
| Validate new incidents at the API boundary | Send blank and non-string titles, invalid service and severity values, and a valid request with a supplied Resolved status. | Invalid requests returned 400 and inserted no documents. The valid request started in Investigating with its title trimmed. |
| Prevent duplicate handoff notes | Send simultaneous Monitoring updates with different notes, then resolve and read the document back. | One update returned 200 and the other 409. Only the accepted note was stored. The final history contained exactly three entries. |
| Keep new incidents visible after a filtered search | In Edge, select Workers, search for invoice and create an API incident called Delayed exports. Resolve it, reload and search for exports. | Saving cleared both filters and displayed the new incident. After reload, the search returned one resolved incident. |

The first two checks run in [the API integration test](tests/api.test.js). To repeat the browser check, start the demo with fresh sample data and follow the last row.
