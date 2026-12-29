# EMS task page redesign

This frontend update sits on the verified cumulative Phase 1–3 version. The backend is unchanged.

## Employee view
- Personal time panel shows the combined automatic + manual recorded time, with live elapsed time added for the running task.
- Distinct green Start and amber Pause controls, Running/Ready/Paused/Closed indicators, and a disabled Start when another timer is active.
- Separate Add manual time and History buttons. Manual entry shows the exact duration to be added, recent sessions for reference, and validation errors. History lists automatic and manual sessions with their start/end, duration and reason, and supports pagination.
- Existing backend overlap, approval, permission and single-timer logic is preserved. Logout continues without stopping a timer.

## Admin and existing full-work-time roles
- Visible full-name assignee chips and a clickable +N more menu containing every assigned employee.
- Created by identifies the task creator separately. Self-created tasks assigned to the creator show that person in both places. Old records without a creator are labeled Not recorded.
- Team work time shows the existing backend aggregate; View work history opens the work-time page already filtered to that task. If the admin is personally assigned, an additional My work time panel appears, separate from the team aggregate. Other users cannot gain team-time access simply by seeing the new UI.

## Verification
- Production frontend build passed; backend from the locally verified Phase 3 package was not altered.
- Included browser smoke test uses intercepted synthetic API data, not a real EMS database. Seven checks cover admin names, creator, overflow, team history navigation, employee timer/manual time/history, and a 390px mobile viewport. Actual rendered previews are included in the package and contain synthetic data only.

## Local testing (Windows)
Open the frontend folder:

```powershell
npm ci
npm run build
npm run dev
```

Use your existing frontend environment settings to point at the tested Phase 3 backend. Do not overwrite your production .env with the example file. Optional synthetic browser test:

```powershell
npm install --no-save --ignore-scripts playwright-core
npx playwright-core install chromium
node tests/task-ui.smoke.cjs
```

The browser suite intercepts every synthetic app/API request, so it cannot record actual employee time. No GitHub main branch or deployed database was changed.
