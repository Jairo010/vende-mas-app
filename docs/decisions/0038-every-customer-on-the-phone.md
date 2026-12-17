# 0038. Every customer on the phone

- **Status**: Accepted
- **Date**: 2026-12-17
- **Related**: ADR 0033 (collections), ADR 0037, API ADR 0065.

---

## Context

The customers list only had the ones on the seller's route, and showed the first 50 of them. The
company wants every customer there.

## Decision

- The pull asks for every customer, with their debts and purchases (`allCustomers=true`). A phone
  that already had data gets the missing ones on its next sync.
- The list reads the database by parts of 50 as it is scrolled. The search covers all of them.
- `core/value-objects/customer-reach.ts` has the API's rules for which customers the user may edit
  and collect from, with what the last pull said. They work offline.
- With a customer of another seller, the card says so, shows the debt and still lets the seller
  schedule a visit and take an order. It does not offer to change the location or the billing data.
- A debt is collected by who is in charge of it, or by anyone during their own visit. Outside a
  visit, a payment is only split among the documents the seller may collect.
- Scheduling a visit for another seller's customer warns that it may replace that seller's visit:
  the phone does not have it (ADR 0037).

## Consequences

- The API has to be updated before the app: an older one refuses `allCustomers`.
- Customers waiting for their route and the deactivated ones stay out of the list, as before.
