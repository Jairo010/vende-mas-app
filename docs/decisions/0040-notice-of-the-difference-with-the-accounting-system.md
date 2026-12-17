# 0040. Notice of the difference with the accounting system

- **Status**: Accepted
- **Date**: 2026-12-17
- **Related**: ADR 0033 (collecting from the customer), API ADR 0068.

---

## Context

The balance on the phone already discounts what sellers collected; the accounting system does not
until the office records it. Sellers saw two amounts and did not know what to collect.

## Decision

- `BillingDifferenceNotice` shows under the customer's balance (customer and visit) and above the
  form that registers a collection. It says by how much both differ and why:
  - payments collected and not recorded there yet: collect the balance of the app;
  - documents off by something else, one by one: the seller may collect, and tells the office.
- Each open document shows its balance there when it is another one.
- It never stops a collection, and nothing shows when both agree.
- A payment registered without connection counts as "to record" at once, and stops counting if the
  seller discards it.

## Consequences

- Right after collecting, the notice shows until the office records the payment: that is expected.
- With a server older than API ADR 0068 there is no notice.
