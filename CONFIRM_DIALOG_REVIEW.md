# ERP confirmation dialog hardening

Base: ERP_frontend main, merge commit 4801e70 (includes Phase 3 and the task UI).
Frontend only. No database or backend changes.

## Behavior
- Confirm awaits the actual API request. The shared dialog owns successful closure.
- Confirm, Cancel, close icon and Escape are blocked while the operation is pending.
- A synchronous in-flight guard prevents rapid duplicate requests.
- Acknowledged success closes immediately; affected lists refresh separately.
- A rejected request displays an error rather than silently re-enabling Confirm.
- Network errors and server errors can occur after a mutation has committed. The UI does not claim success; it offers a safe Close action, blocks repeated submission against the stale target, and refreshes affected lists.
- A missing record is not treated as proof of deletion (it could be stale or inaccessible).
- A nested confirmation owns Escape without closing its parent modal.

The previous code had silent mutation failures and missing pending states on invoice/category confirmations. The user's precise production incident has not been independently captured; the browser test simulates the reported failure pattern with a lost response after server-side deletion.

## Testing
Production build: passed. Existing task UI smoke checks: 7 passed.
New confirmation browser smoke checks: 8 passed, using synthetic intercepted requests only:
success with delayed list refresh/double-click/Escape, lost response after deletion,
403 rejection, 404 stale target, category deletion, invoice deletion/cancel,
nested project team removal, task deletion.

To run on a development machine:
```powershell
npm ci
npm run build
npm install --no-save playwright-core
# Set EMS_CHROMIUM_EXECUTABLE to a compatible installed Chrome/Chromium executable.
node tests/confirm-dialog.smoke.cjs
node tests/task-ui.smoke.cjs
```
If using a local .env that points to an external API, build the test bundle with
VITE_API_BASE_URL=/api/v1. These browser fixtures abort requests to other hosts.
No live deletion is necessary to run these checks.
