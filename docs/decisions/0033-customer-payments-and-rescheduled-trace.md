# 0033. Money goes to the customer's oldest invoice, and a day remembers what was rescheduled

- **Status**: Accepted, amended by ADR 0034 (the photo of a transfer is required)
- **Date**: 2026-12-14
- **Related**: ADR 0027 (one collection across several invoices), API ADR 0056 (oldest first).

---

## Context

Sellers chose an invoice, or all of them, to collect. The business wants one rule: money pays the
oldest invoice. And after rescheduling, the app stayed on the visit, which could be rescheduled
again, while the day it left showed nothing.

## Decision

- **Collecting** is always from the customer. "Una factura" and the collect button of each invoice
  are gone; opened from a sale it is the same. The oldest invoice (issue date, then due date) is
  settled before the next gets anything. The total comes first, then a card per invoice.
- **Methods**: cash, transfer and check. Deposit and card stay in the model for older payments.
- **Photo**: a transfer or a check can carry one, uploaded by the sync. It is not required. A photo
  taken before changing to cash is not sent.
- **Rescheduling** goes back to the previous screen. The day the visit left lists it under
  "Reprogramadas": struck through, with its new day, and it does not open.
  - Kept in `visit_reschedules` (SQLite migration `0015`), only on that phone: reinstalling the app
    or signing in as another user clears it.
  - Another time of the same day leaves no trace, nor does a visit that comes back to that day.
  - It does not count in the day's figures, which are the same as the CRM's.

## Consequences

- The split the phone sends is kept by the server, so an API without ADR 0056 still works.
