# Work Time empty-state and white-screen fix

## Reproduced before the change (production browser bundle, synthetic API)
- A normal successful empty array already displayed zero values and the old empty table label.
- A historical session whose populated employee and task were missing (null) crashed the entire page: "Cannot read properties of null (reading 'email')". MongoDB population can produce null for a missing reference.
- Invalid date filter in the URL caused a white page: "Invalid time value".
- An HTTP 500 was silently displayed as an empty work-time list with zero totals.
The exact production incident has not been captured, but these are reproducible white-screen pathways.

## Changes
- Explicit empty state, zero totals for confirmed empty response, filters and admin action remain available.
- Filtered empty state offers Clear filters.
- Missing historical employee/task references show "Unavailable employee/task" without deleting or hiding sessions.
- Invalid dates and reversed ranges show validation instead of crashing/sending invalid requests.
- Malformed or failed API responses display an error and Retry, not zero records; missing nonempty summary remains unavailable instead of assuming zero.
- Legacy explicit empty response without pagination metadata is handled safely.
- Scoped managers retain the mandatory project filter when resetting filters; backend permissions remain unchanged.
- Manual time dialog explains no tasks and disables submission until a task/employee are selected.

Frontend only. The backend from the preceding upcoming-leave release is unchanged. The cumulative ZIP retains all Phase 1–3 fixes, task UI, confirmation fix and the upcoming-leave feature.

## Verification
Production build passed. Nine new browser checks passed using synthetic API data: normal empty, no tasks, filtered empty, legacy explicit empty, orphaned historical records, invalid date, server failure and recovery, malformed response, scoped manager reset. All seven existing task UI browser checks also passed.
No live data was changed. Run locally (with a compatible Chromium and playwright-core installed) after `npm run build` with the frontend API base set to `/api/v1`:
```
node tests/work-time-empty.smoke.cjs
node tests/task-ui.smoke.cjs
```
