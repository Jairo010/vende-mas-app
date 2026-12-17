# 0036. A moved visit stays on its day, also offline

- **Status**: Accepted. Replaces how ADR 0033 remembers what was rescheduled.
- **Date**: 2026-12-16
- **Related**: ADR 0033, API ADR 0059.

---

## Context

The day a visit left was remembered only on the phone that moved it. What the office moved or gave
to another seller left no trace.

## Decision

- **Offline**, moving a visit to another day closes it as `RESCHEDULED` and creates the new one with
  an id of the phone, sent as `newVisitId`. Another time of the same day edits the same visit.
- SQLite migration `0016` adds to `visits` the one that took its place: id, date and seller. The
  other seller's visit is not on this phone, so its date and name are kept.
- **If the server refuses it**, both visits show as rejected. Discarding puts the visit back on its
  day and removes the new one with everything queued for it.
- **The day** lists "Reprogramadas" and "Reasignadas" from the synced visits. `visit_reschedules` is
  no longer written, only read for what was moved before.
- `findByRange` leaves these visits out unless they are asked for, so lists, figures and the route
  never count them.
- The calendar stops one month ahead.

## Consequences

- It needs an API with ADR 0059: an older one refuses `newVisitId`.
