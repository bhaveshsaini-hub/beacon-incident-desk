# Beacon review request

Review only the Beacon workspace. Read server/app.js, src/main.jsx, shared.js and tests/api.test.js. Do not change the application, Git history or README. Write your findings to CODE0-RESULTS.md in this folder. If you cannot write files, return the report in chat.

For each task, cite the relevant function or route, describe observed behavior, identify a gap or explain why the implementation is sound, and propose one concrete verification with its expected result. Distinguish tests you ran from checks you recommend.

1. Trace creation from the React dialog through POST /api/incidents to MongoDB. Check whitespace, invalid types and a client-supplied Resolved status.
2. Review simultaneous PATCH requests. Can two Monitoring updates both append notes? Check skipped stages, missing IDs and the expected timeline after resolution.
3. Trace the search and service filters when a user creates an API incident while filtering Workers. Review successful saves, failed requests and conflicts. Suggest a reproducible browser check.
