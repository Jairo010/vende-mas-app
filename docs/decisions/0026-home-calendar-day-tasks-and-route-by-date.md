# 0026. Home as a calendar of days, the day's tasks, and the route by date

- **Status**: Accepted
- **Date**: 2026-12-09
- **Related**: app ADR 0007 (optimal route and map), 0014 (come back later); API ADR 0052 (leave a
  visit for later before starting it), API ADR 0036 (visit results).

---

## Context

After the demo, the business asked the phone to work like the CRM agenda: a strip of days with
the totals of each, a day screen with all its tasks, every action inside the task, and a route
built from the day's tasks with a map that names each store. It had to stay free of cost.

## Decision

- **Home**: a horizontal strip of day cards (and the month grid behind the title). Each card shows
  the seller's own tasks by type (V/C/P). Past days show success and failure %, from
  `GET /visits/calendar` (the same numbers as the CRM, cached for offline); today shows
  compliance; coming days show what is pending. Totals come from the phone's database.
- **Day screen** (`/day/[date]`): one list ordered Venta → Cobro → Oportunidad, with the store and
  its address (or zone), no times and no buttons. Done tasks are struck through at the end and do
  not open; they are viewed in "Tareas terminadas" (`/history`).
- **Inside the task**: start, directions (Google Maps navigation from where the seller is),
  "visitar más tarde" (one tap before starting, on its day; with notes after starting),
  reschedule and cancel.
- **Route by date** (`/route?date=`): the header always says which day's route it is.
  - Today: as in ADR 0007, with the tasks left for later last under "Más tarde".
  - A coming day: a preview estimated on the phone from where the seller is now. Never saved,
    never sent to the API, and nothing can be started from it.
  - Done tasks leave the route and are listed struck through at the bottom. Rows open the task;
    the start shortcut on the route was removed.
- **Map**: each stop is a numbered point, colored by task type, with the store name under it.
  Tapping its bubble opens the task. A button grows the map to full screen. Lines are straight
  when the route is estimated (`ROUTES_ADAPTER=estimate`, no paid routing). Builds without the
  Android key still hide the map (ADR 0007).

## Consequences

- The Maps SDK for Android has no cost, but Google asks for a billing account to issue the key:
  only that API is enabled, the key is restricted to `com.codeteg.ventas` + SHA-1, and a budget
  alert is set.
- The API (ADR 0052) must be deployed before this app version.
- Custom markers are snapshotted on Android: they track view changes only for a moment after the
  stops or the theme change, to keep the map smooth.
