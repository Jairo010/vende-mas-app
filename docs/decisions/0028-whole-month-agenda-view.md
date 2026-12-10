# 0028. The whole month of the agenda in one view

- **Status**: Accepted
- **Date**: 2026-12-10
- **Related**: app ADR 0026 (home calendar and the day's tasks), app ADR 0019 (our own calendar).

---

## Context

The home strip of day cards shows three days at a time. Sellers asked to see their whole month at
once, with the same figures (2V 3C 1P, success and failure, compliance), and to look into any day
from there.

## Decision

- **Entry.** The month's title and a "Ver mes completo" button on the home calendar open the
  month view (`/(app)/month`, slides up). The old inline month grid with dots is gone: two month
  views were one too many.
- **Grid.** The month's full weeks, Monday to Sunday, filling the screen. Each cell: the day, the
  tasks by type (2V 3C 1P) and:
  - past: ✓ success % and ✗ failure %, the cell tinted green or red by which is larger;
  - today: highlighted, with its compliance bar and %;
  - later: what is pending.
  Days of the months around it are faded. Swiping sideways (or the arrows) moves a month, the new
  one sliding in from that side; "Hoy" returns to the current month.
- **Same data as the home.** `useAgendaMonth` (shared by both) reads the user's own tasks from the
  device database and the results of past days from the server, so the figures match the home
  cards and the CRM agenda. Offline and never read: counts only.
- **A day.** Pressing a cell opens a sheet over the month: a past day's success and failure and
  its tasks (pending ones open, done ones struck through), today's progress, or what waits on a
  later day; its button opens the day's own screen. Days older than what the phone keeps show the
  figures and say the detail is not on the phone.

- **The home strip selects.** Pressing a day card on the home no longer leaves the screen: the
  card is outlined and the panel under the calendar shows that day. Today keeps its progress card
  and "Ver todas las tareas de hoy"; a past day shows its results with "Ver resumen"; a later day
  what waits with "Ver tareas". "Hoy" and changing month select today (or the month's first day)
  again. "Nueva visita" opens on the selected day when it is a later one.
- **New visit from the month.** Only a "+" in the month's header (its name is read aloud): the
  grid needs the room a labelled button would take.

- **Zoom by levels, not by pixels.** Three levels of how much each day tells: *glance* (the day
  and one dot per kind of task, past days still tinted by how they went), *normal* (counts and
  figures) and *detail* (also the day's stores, pending first and done struck through, up to three
  and "+N más"; the weeks grow and the month scrolls). Pinching moves one level (the grid follows
  the fingers a little as a hint); the − and + buttons do the same for one hand. A light
  vibration marks each change, and the level is kept on the phone for the next time
  (`useAppStore.monthZoom`). Free zoom was left out: the cells would be cut or stretched instead
  of telling more.

- **No store names lying down.** In landscape the closest level is *normal* (counts and
  figures): the names squeezed into wide, short cells read badly and the day's tasks show them
  better. The level chosen upright is kept; lying down it shows as *normal* and "+" stops there.
- **Lying down.** The month view opens in landscape (`expo-screen-orientation`, locked while
  the screen is in focus; every other screen stays upright, also when going from the month into
  a day or a task and back). A rotate button turns it upright and the choice is kept for next
  time (`useAppStore.monthLandscape`). Lying down there is one short bar on top (back, month,
  totals, zoom, rotate, "+") and, as there is neither room under the month nor height for a
  sheet, the day pressed opens in a panel beside the month, which narrows and stays in view; its
  X closes it, and the day open is outlined in the month. The panel has no entering animation:
  right after the screen turns it could stay unseen. Cells wider than tall, or short ones, put the
  day and its counts on one line and the figures side by side; a cell too narrow for "✓67% ✗33%"
  drops the "%" (the panel shows them in full). The layout follows
  the real window size, not the requested orientation.
- **Older installs.** The orientation library is native: an APK built before it reports it
  missing, and the month stays upright without the rotate button instead of failing
  (`canRotateScreen`). The app stays `portrait` in `app.json`; the library's config plugin starts
  iOS upright (`initialOrientation: PORTRAIT_UP`), to be checked on the first iOS build.

## Consequences

- No API or web change.
- Landscape needs a new APK (development and preview); it goes out with the receipts APK, after
  the API is deployed.
