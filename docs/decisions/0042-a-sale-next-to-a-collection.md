# 0042. A sale next to a collection, and one task a day with each seller

- **Status**: Accepted
- **Date**: 2026-12-29
- **Related**: ADR 0037 (warning before replacing a task), API ADR 0074.

---

## Context

A sale scheduled in the week of a collection took its place on the phone and in the office, and the
collection was lost. A seller could also have two tasks with one customer on the same day.

## Decision

- `planActiveVisits` follows API ADR 0074: a sale leaves the collection of its week, without asking.
- **The same customer, day and seller** cannot be repeated. The new visit screen says it next to the
  date, without offering to replace: the day or the seller must change. Moving a visit to a taken
  day shows the same message.
- The rule is checked with what is on the phone. The server never refuses what was scheduled
  offline, so nothing done without internet is lost.

## Consequences

- The API must be deployed first: an older one still takes the collection away when it syncs.
- When the office scheduled a task meanwhile, two may end up on the same day.
