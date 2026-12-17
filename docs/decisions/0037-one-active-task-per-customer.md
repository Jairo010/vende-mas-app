# 0037. One active task per customer, with a warning before replacing it

- **Status**: Accepted
- **Date**: 2026-12-16
- **Related**: ADR 0022 (next visit), ADR 0036, API ADR 0060.

---

## Context

A customer has one active task: a visit under way, or pending from today on. Scheduling another one
replaces it, and the seller must know before it happens, also without internet.

## Decision

- `planActiveVisits` is the API's rule with what is on the phone: what the new visit replaces, what
  stays and whether the seller must confirm.
- **The new visit screen** asks at the end, in a sheet that lists both. The next visit after
  finishing one does not ask when it goes over tasks of the system that nobody touched.
- **Offline**, `schedule` closes the replaced ones in the same transaction. Only the new visit is
  queued: the server applies its own rule when it arrives and has the last word.
- SQLite migration `0017` adds `visits.planned_day`: the day the system planned the visit for.
- If the server refuses the visit and the seller discards it, what it replaced is pending again.

## Consequences

- Visits already on the phone have no `planned_day` until the server sends them again: meanwhile the
  next visit may ask when it did not need to.
- It may replace on the phone something different from the server when the office changed the
  customer's tasks meanwhile. The next sync fixes it.
