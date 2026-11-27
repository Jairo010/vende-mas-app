# 0022. Visits driven by sales and collections, and customers awaiting their route

- **Status**: Accepted
- **Date**: 2026-11-26
- **Related**: app ADR 0015 (mandatory next visit), app ADR 0018 (next collection), API ADR 0046
  (payment dates from the delivery week, customers awaiting their route), API ADR 0047
  (collection tasks of the sales, one pending visit per week).

---

## Context

The server now creates the collection tasks of every sale. They fall on the customer's route
days of the weeks after the delivery, and a next one appears when the last task leaves money
owed. Asking the seller to schedule the next visit after every visit duplicated that work. Routes
are also broken in practice, so sellers must be able to pick any day. A prospect promoted during a
sale only becomes a customer once the CRM gives it a route, and until then the phone must not show
it.

## Decision

### Customers awaiting their route

- `customers.awaiting_route` (drizzle `0012_customers_awaiting_route`) comes from the pull
  (`awaitingRoute`). It is also set locally when a prospect without a zone is promoted, or when the
  seller creates an active customer, which mirrors the API.
- These customers are left out of the customers search and pickers, the agenda and route
  (`findByRange` without `customerId`), and the collections list. Screens that open by id still
  work, so the visit in progress finishes and its sale stays in Ventas.
- "Activar cliente" in the new-visit wizard is removed: a prospect only gets an opportunity
  visit. The billing data screen says the customer becomes active once it has a route.

### Sales

- The delivery date is required. A sale cannot be confirmed without one.
- The seller no longer picks payment dates. `collectionDates` (`core/value-objects/
  collection-calendar.ts`, the same rule as the API) gives the first route day of each week after
  the delivery, and the local receivable uses those dates.
- The preview says the dates are provisional when the customer has no route. The receivable always
  opens with the sale (`receivableOpensOn` is gone).
- A collection visit invites the seller to take a new order in the same visit.

### Next visit (replaces the rule of app ADR 0015)

`followUpNeed` (`core/value-objects/next-visit.ts`) decides when a visit is finished:

| Result | When | What the seller sees |
| --- | --- | --- |
| `NONE` | The customer is lost, a sale was taken (outcome or an order linked to the visit), or the customer owes and has another collection task pending | Back to the agenda |
| `AUTO_COLLECTION` | The customer owes and this was its last task | A notice; the server creates next week's task |
| `ASK` | Anything else | The mandatory next visit (held as before) |

- When the next visit is required, the date step offers **"Siguiente semana"** (the first route day
  of next calendar week, or a week from today without a route) and **"Elegir fecha"** (any future
  day). The 1 week / 2 weeks / 1 month presets and the route-day lock of the calendar are removed.
- Rescheduling no longer limits sellers to route days either.

## Consequences

- After a sale, or a collection that leaves money owed, the seller goes straight back to the agenda.
- The next pull brings the collection tasks created by the server. Offline, they appear when the
  phone syncs.
- When the seller's route days differ from another seller's (ZONE mode), the local preview may
  differ from the server's dates. The pull brings the server's dates.
