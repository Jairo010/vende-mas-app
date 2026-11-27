# 0023. Visits on their day, sales edited during the visit, lost customers with a reason

- **Status**: Accepted
- **Date**: 2026-11-27
- **Related**: app ADR 0015 (mandatory next visit), app ADR 0022 (sale-driven tasks), API ADR 0048.

---

## Context

The API now refuses:

- a check-in on a day that is not the visit's;
- an edit of a sale whose visit ended;
- a "not interested" without a reason.

The seller must see these rules on the phone, offline, before the sync rejects anything.

## Decision

### The day of the visit

- `VisitEntity.canStartOn(today, dayOf)` and `isOverdueOn(today, dayOf)`. Dates come from the
  business calendar (`todayKey` / `toDateKey`); the entity stays free of the date utilities.
- The visit screen, agenda and route offer "Iniciar" only on today's visits. The repository
  checks the same rule (`VisitNotForTodayError`).
- A pending visit of a past day shows the "Vencida" badge (agenda card) and a banner. Its main
  button opens the reschedule sheet, starting on today. A future one says when it can start.
- The reschedule is the usual `VISIT RESCHEDULE`: the server marks it as overdue from the op's
  `clientTimestamp` and shows who moved it in the CRM.

### Editing a sale during its visit

- The sales of a visit are tappable from the visit. The sale shows "Editar venta" when
  `OrderEntity.canBeEdited(visitInProgress, collected)` holds and it is the seller's own sale.
- `order/new` takes `orderId`. The draft (key `order:<id>`) is seeded from the saved sale, and
  confirming calls `IOrderRepositoryPort.update`.
- The repository reprices the lines, rebuilds the receivable's installments (nothing was
  collected) and queues `ORDER UPDATE`. It always adds an operation, even while the
  `ORDER CREATE` is unsent: the outbox goes in order, and a CREATE being pushed is never
  rewritten.
- The customer gets the sale's email when the visit ends (server side).

### Next visit (unchanged, now covered by tests)

- A collection where the customer pays everything holds the seller until the next visit is
  scheduled, also after a cash (SINGLE) sale. The hold is persisted, so closing the app does not
  skip it. Money left, or another sale still owed, needs no scheduling.

### Lost customers

- "No le interesa" can be chosen in collection visits too.
- The confirmation sheet asks for a reason (`CUSTOMER_LOST_REASONS`) and a detail of at least
  5 characters. The `VISIT COMPLETE` payload carries `lost {reason, detail}`.
- A local `customers.lost` column (drizzle `0013_customers_lost`, from `lostAt` in the pull)
  is set at once. A lost customer leaves search and pickers, so it gets no new visits or sales.
  Its collection tasks and debts stay visible.

## Consequences

- A seller who did not visit a store yesterday cannot check in today without rescheduling:
  the office sees each of those moves.
- An edited sale queues one more operation; the server applies them in order.
